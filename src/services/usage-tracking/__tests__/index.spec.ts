import { describe, it, expect, vi, beforeEach, afterEach } from "vitest"
import { promises as fs } from "fs"
import * as path from "path"
import type { HistoryItem } from "@roo-code/types"
import { updateUsageTracking, getUsageTrackingData, getUsageSummary, markTaskCompleted } from "../index"
import { safeWriteJson } from "../../../utils/safeWriteJson"
import { getGlobalRooDirectory, readFileIfExists } from "../../roo-config"

// Mock dependencies
vi.mock("../../../utils/safeWriteJson")
vi.mock("../../roo-config")
vi.mock("fs", () => ({
	promises: {},
}))

const mockSafeWriteJson = vi.mocked(safeWriteJson)
const mockGetGlobalRooDirectory = vi.mocked(getGlobalRooDirectory)
const mockReadFileIfExists = vi.mocked(readFileIfExists)

describe("Usage Tracking Service", () => {
	const mockGlobalRooDir = "/mock/.roo"
	const mockFilePath = path.join(mockGlobalRooDir, "usage-tracking.json")

	const mockHistoryItems: HistoryItem[] = [
		{
			id: "task-1",
			number: 1,
			ts: Date.now(),
			task: "Create a login button",
			tokensIn: 1000,
			tokensOut: 2000,
			cacheWrites: 100,
			cacheReads: 200,
			totalCost: 3.5,
			mode: "code",
		},
		{
			id: "task-2",
			number: 2,
			ts: Date.now() + 1000,
			task: "Add authentication",
			tokensIn: 1500,
			tokensOut: 2500,
			cacheWrites: 150,
			cacheReads: 250,
			totalCost: 4.25,
			mode: "architect",
		},
	]

	beforeEach(() => {
		vi.clearAllMocks()
		mockGetGlobalRooDirectory.mockReturnValue(mockGlobalRooDir)
	})

	afterEach(() => {
		vi.resetAllMocks()
	})

	describe("updateUsageTracking", () => {
		it("should create new usage tracking file when none exists", async () => {
			mockReadFileIfExists.mockResolvedValue(null)

			await updateUsageTracking(mockHistoryItems)

			expect(mockSafeWriteJson).toHaveBeenCalledWith(
				mockFilePath,
				expect.objectContaining({
					version: "1.0.0",
					lastUpdated: expect.any(String),
					tasks: expect.arrayContaining([
						expect.objectContaining({
							taskId: "task-1",
							taskModes: ["code"],
							taskCost: 3.5,
							taskInputToken: 1000,
							taskOutputToken: 2000,
							taskInputCache: 100,
							taskOutputCache: 200,
							taskState: "active",
							taskWorkspace: "Unknown",
							taskUpdatedAt: expect.any(String),
						}),
						expect.objectContaining({
							taskId: "task-2",
							taskModes: ["architect"],
							taskCost: 4.25,
							taskInputToken: 1500,
							taskOutputToken: 2500,
							taskInputCache: 150,
							taskOutputCache: 250,
							taskState: "active",
							taskWorkspace: "Unknown",
							taskUpdatedAt: expect.any(String),
						}),
					]),
				}),
			)
		})

		it("should update existing tasks and mark missing ones as deleted", async () => {
			const existingData = JSON.stringify({
				version: "1.0.0",
				lastUpdated: "2023-01-01T00:00:00.000Z",
				tasks: [
					{
						taskId: "task-1",
						taskModes: ["code"],
						taskCost: 3.5,
						taskInputToken: 1000,
						taskOutputToken: 2000,
						taskInputCache: 100,
						taskOutputCache: 200,
						taskState: "active",
						taskWorkspace: "Unknown",
						taskUpdatedAt: "2023-01-01T00:00:00.000Z",
					},
					{
						taskId: "task-3",
						taskModes: ["code"],
						taskCost: 1.0,
						taskInputToken: 500,
						taskOutputToken: 500,
						taskInputCache: 50,
						taskOutputCache: 50,
						taskState: "active",
						taskWorkspace: "Unknown",
						taskUpdatedAt: "2023-01-01T00:00:00.000Z",
					},
				],
			})

			mockReadFileIfExists.mockResolvedValue(existingData)

			await updateUsageTracking([mockHistoryItems[0]]) // Only include task-1

			expect(mockSafeWriteJson).toHaveBeenCalledWith(
				mockFilePath,
				expect.objectContaining({
					tasks: expect.arrayContaining([
						expect.objectContaining({
							taskId: "task-1",
							taskState: "completed",
						}),
						expect.objectContaining({
							taskId: "task-3",
							taskState: "deleted",
							taskUpdatedAt: expect.any(String),
						}),
					]),
				}),
			)
		})

		it("should handle corrupted JSON gracefully", async () => {
			mockReadFileIfExists.mockResolvedValue("invalid json")

			await expect(updateUsageTracking(mockHistoryItems)).resolves.not.toThrow()

			expect(mockSafeWriteJson).toHaveBeenCalledWith(
				mockFilePath,
				expect.objectContaining({
					version: "1.0.0",
					tasks: expect.any(Array),
				}),
			)
		})

		it("should not throw on file operation errors", async () => {
			mockReadFileIfExists.mockRejectedValue(new Error("File access error"))

			await expect(updateUsageTracking(mockHistoryItems)).resolves.not.toThrow()
		})
	})

	describe("getUsageTrackingData", () => {
		it("should return parsed data when file exists", async () => {
			const mockData = {
				version: "1.0.0",
				lastUpdated: "2023-01-01T00:00:00.000Z",
				tasks: [],
			}

			mockReadFileIfExists.mockResolvedValue(JSON.stringify(mockData))

			const result = await getUsageTrackingData()

			expect(result).toEqual(mockData)
		})

		it("should return default structure when file doesn't exist", async () => {
			mockReadFileIfExists.mockResolvedValue(null)

			const result = await getUsageTrackingData()

			expect(result).toEqual({
				version: "1.0.0",
				lastUpdated: expect.any(String),
				tasks: [],
			})
		})
	})

	describe("getUsageSummary", () => {
		it("should calculate correct totals and breakdowns", async () => {
			const mockData = {
				version: "1.0.0",
				lastUpdated: "2023-01-01T00:00:00.000Z",
				tasks: [
					{
						taskId: "task-1",
						taskModes: ["code"],
						taskCost: 3.5,
						taskInputToken: 1000,
						taskOutputToken: 2000,
						taskInputCache: 100,
						taskOutputCache: 200,
						taskState: "completed",
						taskWorkspace: "Unknown",
					},
					{
						taskId: "task-2",
						taskModes: ["architect", "security"],
						taskCost: 4.0,
						taskInputToken: 1500,
						taskOutputToken: 2500,
						taskInputCache: 150,
						taskOutputCache: 250,
						taskState: "completed",
						taskWorkspace: "Unknown",
					},
				],
			}

			mockReadFileIfExists.mockResolvedValue(JSON.stringify(mockData))

			const result = await getUsageSummary()

			expect(result).toEqual({
				totalCost: 7.5,
				totalInputTokens: 2500,
				totalOutputTokens: 4500,
				totalCacheWrites: 250,
				totalCacheReads: 450,
				modeBreakdown: {
					code: {
						totalCost: 3.5,
						totalInputTokens: 1000,
						totalOutputTokens: 2000,
						totalCacheWrites: 100,
						totalCacheReads: 200,
						taskCount: 1,
					},
					architect: {
						totalCost: 2.0, // 4.00 / 2 modes
						totalInputTokens: 750, // 1500 / 2 modes
						totalOutputTokens: 1250, // 2500 / 2 modes
						totalCacheWrites: 75, // 150 / 2 modes
						totalCacheReads: 125, // 250 / 2 modes
						taskCount: 0.5, // 1 / 2 modes
					},
					security: {
						totalCost: 2.0, // 4.00 / 2 modes
						totalInputTokens: 750, // 1500 / 2 modes
						totalOutputTokens: 1250, // 2500 / 2 modes
						totalCacheWrites: 75, // 150 / 2 modes
						totalCacheReads: 125, // 250 / 2 modes
						taskCount: 0.5, // 1 / 2 modes
					},
				},
			})
		})

		it("should return zero values when no data exists", async () => {
			mockReadFileIfExists.mockResolvedValue(null)

			const result = await getUsageSummary()

			expect(result).toEqual({
				totalCost: 0,
				totalInputTokens: 0,
				totalOutputTokens: 0,
				totalCacheWrites: 0,
				totalCacheReads: 0,
				modeBreakdown: {},
			})
		})
	})

	describe("markTaskCompleted", () => {
		it("should mark an existing task as completed", async () => {
			const mockData = {
				version: "1.0.0",
				lastUpdated: "2023-01-01T00:00:00.000Z",
				tasks: [
					{
						taskId: "task-1",
						taskModes: ["code"],
						taskCost: 3.5,
						taskInputToken: 1000,
						taskOutputToken: 2000,
						taskInputCache: 100,
						taskOutputCache: 200,
						taskState: "active",
						taskWorkspace: "Unknown",
						taskUpdatedAt: "2023-01-01T00:00:00.000Z",
					},
				],
			}

			mockReadFileIfExists.mockResolvedValue(JSON.stringify(mockData))

			await markTaskCompleted("task-1")

			expect(mockSafeWriteJson).toHaveBeenCalledWith(
				mockFilePath,
				expect.objectContaining({
					tasks: [
						expect.objectContaining({
							taskId: "task-1",
							taskState: "completed",
							taskUpdatedAt: expect.any(String),
						}),
					],
				}),
			)
		})

		it("should do nothing if task doesn't exist", async () => {
			const mockData = {
				version: "1.0.0",
				lastUpdated: "2023-01-01T00:00:00.000Z",
				tasks: [],
			}

			mockReadFileIfExists.mockResolvedValue(JSON.stringify(mockData))

			await markTaskCompleted("nonexistent-task")

			expect(mockSafeWriteJson).not.toHaveBeenCalled()
		})
	})
})
