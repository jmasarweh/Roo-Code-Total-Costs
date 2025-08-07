import * as path from "path"
import { safeWriteJson } from "../../utils/safeWriteJson"
import { getGlobalRooDirectory, readFileIfExists } from "../roo-config"
import type { HistoryItem } from "@roo-code/types"
import type { PersistentUsageStorage, PersistentUsageItem } from "@roo-code/types"

/**
 * Usage tracking service that maintains persistent cost and token data
 * independent of task history lifecycle. Data is stored in the global .roo
 * directory to prevent accidental user access from VSCode.
 */

const USAGE_TRACKING_FILE = "usage-tracking.json"

/**
 * Gets the path to the usage tracking JSON file in the global .roo directory
 */
function getUsageTrackingFilePath(): string {
	const globalRooDir = getGlobalRooDirectory()
	return path.join(globalRooDir, USAGE_TRACKING_FILE)
}

/**
 * Loads the existing usage tracking data from disk
 */
async function loadUsageTrackingData(): Promise<PersistentUsageStorage> {
	const filePath = getUsageTrackingFilePath()
	const content = await readFileIfExists(filePath)

	if (!content) {
		// Return default structure if file doesn't exist
		return {
			version: "1.0.0",
			lastUpdated: new Date().toISOString(),
			tasks: [],
		}
	}

	try {
		const data = JSON.parse(content) as PersistentUsageStorage
		// Ensure we have the required structure
		return {
			version: data.version || "1.0.0",
			lastUpdated: data.lastUpdated || new Date().toISOString(),
			tasks: Array.isArray(data.tasks) ? data.tasks : [],
		}
	} catch (error) {
		console.error("Failed to parse usage tracking data, starting fresh:", error)
		return {
			version: "1.0.0",
			lastUpdated: new Date().toISOString(),
			tasks: [],
		}
	}
}

/**
 * Saves usage tracking data to disk using atomic write operations
 */
async function saveUsageTrackingData(data: PersistentUsageStorage): Promise<void> {
	const filePath = getUsageTrackingFilePath()
	data.lastUpdated = new Date().toISOString()
	await safeWriteJson(filePath, data)
}

/**
 * Converts a HistoryItem to a PersistentUsageItem
 */
function historyItemToPersistentUsageItem(
	historyItem: HistoryItem,
	state: "active" | "completed" | "deleted" = "active",
): PersistentUsageItem {
	return {
		taskId: historyItem.id,
		taskModes: historyItem.mode ? [historyItem.mode] : ["Unknown"],
		taskCost: historyItem.totalCost || 0,
		taskInputToken: historyItem.tokensIn || 0,
		taskOutputToken: historyItem.tokensOut || 0,
		taskInputCache: historyItem.cacheWrites || 0,
		taskOutputCache: historyItem.cacheReads || 0,
		taskState: state,
		taskWorkspace: historyItem.workspace || "Unknown",
		taskUpdatedAt: new Date().toISOString(),
	}
}

/**
 * Updates the usage tracking database with current task history.
 * - Updates existing tasks if they exist
 * - Adds new tasks
 * - Marks tasks as deleted if they're no longer in the history
 */
export async function updateUsageTracking(currentTasks: HistoryItem[]): Promise<void> {
	try {
		const data = await loadUsageTrackingData()
		const currentTaskIds = new Set(currentTasks.map((task) => task.id))
		const updatedTasks: PersistentUsageItem[] = []

		// Create a map of current tasks for quick lookup
		const currentTaskMap = new Map<string, HistoryItem>()
		currentTasks.forEach((task) => {
			currentTaskMap.set(task.id, task)
		})

		// Process existing tracked tasks
		for (const existingTask of data.tasks) {
			if (currentTaskIds.has(existingTask.taskId)) {
				// Task still exists, update it with current data
				const currentTask = currentTaskMap.get(existingTask.taskId)!
				const updatedTask = historyItemToPersistentUsageItem(currentTask, "completed")

				// Preserve accumulated modes if they exist
				if (
					existingTask.taskModes.length > 1 ||
					(existingTask.taskModes.length === 1 && !updatedTask.taskModes.includes(existingTask.taskModes[0]))
				) {
					// Merge modes, keeping unique values
					const allModes = [...new Set([...existingTask.taskModes, ...updatedTask.taskModes])]
					updatedTask.taskModes = allModes
				}

				updatedTasks.push(updatedTask)
				currentTaskIds.delete(existingTask.taskId) // Remove from set so we don't add it again
			} else {
				// Task no longer exists in current history, mark as deleted
				const deletedTask: PersistentUsageItem = {
					...existingTask,
					taskState: "deleted",
					taskUpdatedAt: new Date().toISOString(),
				}
				updatedTasks.push(deletedTask)
			}
		}

		// Add new tasks that weren't in the previous tracking data
		for (const taskId of currentTaskIds) {
			const newTask = currentTaskMap.get(taskId)!
			const persistentTask = historyItemToPersistentUsageItem(newTask, "active")
			updatedTasks.push(persistentTask)
		}

		// Save updated data
		const updatedData: PersistentUsageStorage = {
			...data,
			tasks: updatedTasks,
		}

		await saveUsageTrackingData(updatedData)
	} catch (error) {
		console.error("Failed to update usage tracking:", error)
		// Don't throw - this is a background operation that shouldn't break the main flow
	}
}

/**
 * Loads all usage tracking data for display purposes
 */
export async function getUsageTrackingData(): Promise<PersistentUsageStorage> {
	return await loadUsageTrackingData()
}

/**
 * Manually marks a specific task as completed
 */
export async function markTaskCompleted(taskId: string): Promise<void> {
	try {
		const data = await loadUsageTrackingData()
		const taskIndex = data.tasks.findIndex((task: PersistentUsageItem) => task.taskId === taskId)

		if (taskIndex >= 0) {
			data.tasks[taskIndex] = {
				...data.tasks[taskIndex],
				taskState: "completed",
				taskUpdatedAt: new Date().toISOString(),
			}

			await saveUsageTrackingData(data)
		}
	} catch (error) {
		console.error("Failed to mark task as completed:", error)
	}
}

/**
 * Gets summary statistics from all tracked usage data
 */
export async function getUsageSummary(currentWorkspace?: string): Promise<{
	totalCost: number
	totalInputTokens: number
	totalOutputTokens: number
	totalCacheWrites: number
	totalCacheReads: number
	modeBreakdown: Record<
		string,
		{
			totalCost: number
			totalInputTokens: number
			totalOutputTokens: number
			totalCacheWrites: number
			totalCacheReads: number
			taskCount: number
		}
	>
}> {
	try {
		const data = await loadUsageTrackingData()

		let totalCost = 0
		let totalInputTokens = 0
		let totalOutputTokens = 0
		let totalCacheWrites = 0
		let totalCacheReads = 0
		const modeBreakdown: Record<string, any> = {}

		for (const task of data.tasks) {
			// Filter by workspace if specified
			if (currentWorkspace && task.taskWorkspace !== currentWorkspace) {
				continue
			}

			// Include all tasks regardless of state for billing accuracy
			totalCost += task.taskCost
			totalInputTokens += task.taskInputToken
			totalOutputTokens += task.taskOutputToken
			totalCacheWrites += task.taskInputCache
			totalCacheReads += task.taskOutputCache

			// Process each mode for this task
			for (const mode of task.taskModes) {
				if (!modeBreakdown[mode]) {
					modeBreakdown[mode] = {
						totalCost: 0,
						totalInputTokens: 0,
						totalOutputTokens: 0,
						totalCacheWrites: 0,
						totalCacheReads: 0,
						taskCount: 0,
					}
				}

				// Divide costs/tokens across all modes for this task
				const modeCount = task.taskModes.length
				modeBreakdown[mode].totalCost += task.taskCost / modeCount
				modeBreakdown[mode].totalInputTokens += task.taskInputToken / modeCount
				modeBreakdown[mode].totalOutputTokens += task.taskOutputToken / modeCount
				modeBreakdown[mode].totalCacheWrites += task.taskInputCache / modeCount
				modeBreakdown[mode].totalCacheReads += task.taskOutputCache / modeCount
				modeBreakdown[mode].taskCount += 1 / modeCount
			}
		}

		return {
			totalCost,
			totalInputTokens,
			totalOutputTokens,
			totalCacheWrites,
			totalCacheReads,
			modeBreakdown,
		}
	} catch (error) {
		console.error("[getUsageSummary] Failed to get usage summary:", error)
		return {
			totalCost: 0,
			totalInputTokens: 0,
			totalOutputTokens: 0,
			totalCacheWrites: 0,
			totalCacheReads: 0,
			modeBreakdown: {},
		}
	}
}
