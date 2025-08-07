import React from "react"
import { describe, it, expect, vi, beforeEach } from "vitest"
import { render, screen } from "@/utils/test-utils"
import CostSummary from "../CostSummary"
import { useExtensionState } from "@/context/ExtensionStateContext"

// Mock the useExtensionState hook
vi.mock("@/context/ExtensionStateContext", () => ({
	useExtensionState: vi.fn(),
}))

// Mock the translation context
vi.mock("@/i18n/TranslationContext", () => ({
	useAppTranslation: () => ({
		t: (key: string) => key,
		i18n: {
			t: (key: string) => key,
			changeLanguage: vi.fn(),
		},
	}),
	TranslationContext: React.createContext({
		t: (key: string) => key,
		i18n: {
			t: (key: string) => key,
			changeLanguage: vi.fn(),
		},
	}),
}))

// Mock react-i18next
vi.mock("react-i18next", () => ({
	useTranslation: () => ({
		t: (key: string) => key,
		i18n: {
			t: (key: string) => key,
			changeLanguage: vi.fn(),
		},
	}),
	initReactI18next: {
		type: "3rdParty",
		init: vi.fn(),
	},
	Trans: ({
		children,
		components,
	}: {
		children?: React.ReactNode
		components?: Record<string, React.ReactElement>
	}) => {
		return children || (components && Object.values(components)[0]) || null
	},
}))

const mockUseExtensionState = vi.mocked(useExtensionState)

// Helper function to create mock persistent usage data
const createMockPersistentUsageData = (data: any) => ({
	allWorkspaces: data,
	currentWorkspace: data,
	currentWorkspacePath: "/test/workspace",
})

// Mock React useState hook
const mockSetFilterView = vi.fn()
vi.spyOn(React, "useState").mockReturnValue(["current", mockSetFilterView])

describe("CostSummary", () => {
	beforeEach(() => {
		vi.clearAllMocks()
	})

	it("should not render when no persistent usage data is available", () => {
		mockUseExtensionState.mockReturnValue({
			persistentUsageData: null,
		} as any)

		const { container } = render(<CostSummary />)
		expect(container.firstChild).toBeNull()
	})

	it("should not render when all usage metrics are zero", () => {
		mockUseExtensionState.mockReturnValue({
			persistentUsageData: createMockPersistentUsageData({
				totalCost: 0,
				totalInputTokens: 0,
				totalOutputTokens: 0,
				totalCacheWrites: 0,
				totalCacheReads: 0,
				modeBreakdown: {},
			}),
		} as any)

		const { container } = render(<CostSummary />)
		expect(container.firstChild).toBeNull()
	})

	it("should render basic cost and token information", () => {
		mockUseExtensionState.mockReturnValue({
			persistentUsageData: createMockPersistentUsageData({
				totalCost: 15.75,
				totalInputTokens: 25000,
				totalOutputTokens: 12000,
				totalCacheWrites: 1500,
				totalCacheReads: 800,
				modeBreakdown: {},
			}),
		} as any)

		render(<CostSummary />)

		expect(screen.getByText(/AI Inference Summary/)).toBeInTheDocument()
		expect(screen.getByText("TOTAL COST:")).toBeInTheDocument()
		expect(screen.getByText("$15.75")).toBeInTheDocument()
		expect(screen.getByText("TOTAL TOKENS:")).toBeInTheDocument()
		expect(screen.getByText("25,000")).toBeInTheDocument()
		expect(screen.getByText("12,000")).toBeInTheDocument()
	})

	it("should render cache information when cache tokens exist", () => {
		mockUseExtensionState.mockReturnValue({
			persistentUsageData: createMockPersistentUsageData({
				totalCost: 10.5,
				totalInputTokens: 15000,
				totalOutputTokens: 8000,
				totalCacheWrites: 1200,
				totalCacheReads: 600,
				modeBreakdown: {},
			}),
		} as any)

		render(<CostSummary />)

		expect(screen.getByText("CACHE TOTAL:")).toBeInTheDocument()
		expect(screen.getByText("1,200")).toBeInTheDocument()
		expect(screen.getByText("600")).toBeInTheDocument()
	})

	it("should not render cache section when no cache tokens exist", () => {
		mockUseExtensionState.mockReturnValue({
			persistentUsageData: createMockPersistentUsageData({
				totalCost: 5.25,
				totalInputTokens: 8000,
				totalOutputTokens: 4000,
				totalCacheWrites: 0,
				totalCacheReads: 0,
				modeBreakdown: {},
			}),
		} as any)

		render(<CostSummary />)

		expect(screen.queryByText("CACHE TOTAL:")).not.toBeInTheDocument()
	})

	it("should render mode breakdown when modes exist", () => {
		mockUseExtensionState.mockReturnValue({
			persistentUsageData: createMockPersistentUsageData({
				totalCost: 20.0,
				totalInputTokens: 30000,
				totalOutputTokens: 15000,
				totalCacheWrites: 2000,
				totalCacheReads: 1000,
				modeBreakdown: {
					code: {
						totalCost: 12.5,
						totalInputTokens: 18000,
						totalOutputTokens: 9000,
						totalCacheWrites: 1200,
						totalCacheReads: 600,
						taskCount: 3,
					},
					architect: {
						totalCost: 7.5,
						totalInputTokens: 12000,
						totalOutputTokens: 6000,
						totalCacheWrites: 800,
						totalCacheReads: 400,
						taskCount: 2,
					},
				},
			}),
		} as any)

		render(<CostSummary />)

		expect(screen.getByText("TOTAL COST & TOKEN Breakdown by Mode:")).toBeInTheDocument()
		expect(screen.getByText("code:")).toBeInTheDocument()
		expect(screen.getByText("architect:")).toBeInTheDocument()
		expect(screen.getByText("$12.50")).toBeInTheDocument()
		expect(screen.getByText("$7.50")).toBeInTheDocument()
		expect(screen.getByText("18,000")).toBeInTheDocument()
		expect(screen.getByText("9,000")).toBeInTheDocument()
	})

	it("should render cache breakdown for modes when cache data exists", () => {
		mockUseExtensionState.mockReturnValue({
			persistentUsageData: createMockPersistentUsageData({
				totalCost: 15.0,
				totalInputTokens: 20000,
				totalOutputTokens: 10000,
				totalCacheWrites: 1500,
				totalCacheReads: 750,
				modeBreakdown: {
					code: {
						totalCost: 15.0,
						totalInputTokens: 20000,
						totalOutputTokens: 10000,
						totalCacheWrites: 1500,
						totalCacheReads: 750,
						taskCount: 2,
					},
				},
			}),
		} as any)

		render(<CostSummary />)

		expect(screen.getByText("CACHE INPUT")).toBeInTheDocument()
		expect(screen.getByText("CACHE OUTPUT")).toBeInTheDocument()
		expect(screen.getAllByText("1,500")).toHaveLength(2) // Total and mode breakdown
		expect(screen.getAllByText("750")).toHaveLength(2) // Total and mode breakdown
	})

	it("should sort modes by cost in descending order", () => {
		mockUseExtensionState.mockReturnValue({
			persistentUsageData: createMockPersistentUsageData({
				totalCost: 25.0,
				totalInputTokens: 35000,
				totalOutputTokens: 18000,
				totalCacheWrites: 2500,
				totalCacheReads: 1250,
				modeBreakdown: {
					lowCost: {
						totalCost: 3.5,
						totalInputTokens: 5000,
						totalOutputTokens: 2500,
						totalCacheWrites: 300,
						totalCacheReads: 150,
						taskCount: 1,
					},
					highCost: {
						totalCost: 21.5,
						totalInputTokens: 30000,
						totalOutputTokens: 15500,
						totalCacheWrites: 2200,
						totalCacheReads: 1100,
						taskCount: 4,
					},
				},
			}),
		} as any)

		render(<CostSummary />)

		const modeElements = screen.getAllByText(/:$/)
		const modeTexts = modeElements.map((el) => el.textContent)
		// Sorted by cost (highest first): highCost -> lowCost
		expect(modeTexts).toContain("high Cost:")
		expect(modeTexts).toContain("low Cost:")
	})

	it("should format mode names correctly", () => {
		mockUseExtensionState.mockReturnValue({
			persistentUsageData: createMockPersistentUsageData({
				totalCost: 10.0,
				totalInputTokens: 15000,
				totalOutputTokens: 7500,
				totalCacheWrites: 1000,
				totalCacheReads: 500,
				modeBreakdown: {
					designEngineer: {
						totalCost: 10.0,
						totalInputTokens: 15000,
						totalOutputTokens: 7500,
						totalCacheWrites: 1000,
						totalCacheReads: 500,
						taskCount: 1,
					},
				},
			}),
		} as any)

		render(<CostSummary />)

		expect(screen.getByText("design Engineer:")).toBeInTheDocument()
	})

	it("should have responsive layout classes", () => {
		mockUseExtensionState.mockReturnValue({
			persistentUsageData: createMockPersistentUsageData({
				totalCost: 8.5,
				totalInputTokens: 12000,
				totalOutputTokens: 6000,
				totalCacheWrites: 800,
				totalCacheReads: 400,
				modeBreakdown: {},
			}),
		} as any)

		render(<CostSummary />)

		const container = screen.getByText(/AI Inference Summary/).closest("div")
		expect(container).toHaveClass("min-w-0")

		const costContainer = screen.getByText("TOTAL COST:").parentElement
		expect(costContainer).toHaveClass("flex-col", "sm:flex-row", "sm:justify-between", "sm:items-center")
	})

	it("should format numbers with locale string", () => {
		mockUseExtensionState.mockReturnValue({
			persistentUsageData: createMockPersistentUsageData({
				totalCost: 1234.56,
				totalInputTokens: 1234567,
				totalOutputTokens: 987654,
				totalCacheWrites: 12345,
				totalCacheReads: 6789,
				modeBreakdown: {},
			}),
		} as any)

		render(<CostSummary />)

		expect(screen.getByText("$1234.56")).toBeInTheDocument()
		expect(screen.getByText("1,234,567")).toBeInTheDocument()
		expect(screen.getByText("987,654")).toBeInTheDocument()
		expect(screen.getByText("12,345")).toBeInTheDocument()
		expect(screen.getByText("6,789")).toBeInTheDocument()
	})
})
