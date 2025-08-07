import React, { useState } from "react"
import { useExtensionState } from "@/context/ExtensionStateContext"
import { useAppTranslation } from "@/i18n/TranslationContext"

type FilterView = "all" | "current"

const CostSummary: React.FC = () => {
	const { t } = useAppTranslation()
	const { persistentUsageData } = useExtensionState()
	const [filterView, setFilterView] = useState<FilterView>("current")

	// Don't render if there's no usage data
	if (!persistentUsageData) {
		return null
	}

	// Select data based on current filter
	const selectedData = filterView === "all" ? persistentUsageData.allWorkspaces : persistentUsageData.currentWorkspace

	const { totalCost, totalInputTokens, totalOutputTokens, totalCacheWrites, totalCacheReads, modeBreakdown } =
		selectedData

	// Don't render if there are no costs tracked for the selected view
	if (totalCost === 0 && totalInputTokens === 0 && totalOutputTokens === 0) {
		return null
	}

	const sortedModes = Object.entries(modeBreakdown).sort(([, a], [, b]) => b.totalCost - a.totalCost)
	const totalCacheTokens = totalCacheWrites + totalCacheReads

	const getWorkspaceDisplayName = () => {
		if (filterView === "all") {
			return "All Workspaces"
		}
		// Extract just the folder name from the full path
		const workspaceName = persistentUsageData.currentWorkspacePath.split(/[\\/]/).pop() || "Current Workspace"
		return workspaceName
	}

	return (
		<div className="bg-vscode-editor-background border border-vscode-panel-border rounded-lg p-4 mb-4 min-w-0">
			<div className="flex items-center justify-between mb-3">
				<h3 className="text-vscode-foreground font-semibold text-sm flex items-center">
					<span className="codicon codicon-graph mr-2" />
					AI Inference Summary - {getWorkspaceDisplayName()}
				</h3>

				{/* Filter toggle */}
				<div className="flex bg-vscode-input-background border border-vscode-input-border rounded overflow-hidden">
					<button
						onClick={() => setFilterView("current")}
						className={`px-2 py-1 text-xs transition-colors ${
							filterView === "current"
								? "bg-vscode-button-background text-vscode-button-foreground"
								: "text-vscode-descriptionForeground hover:text-vscode-foreground"
						}`}>
						Current
					</button>
					<button
						onClick={() => setFilterView("all")}
						className={`px-2 py-1 text-xs transition-colors ${
							filterView === "all"
								? "bg-vscode-button-background text-vscode-button-foreground"
								: "text-vscode-descriptionForeground hover:text-vscode-foreground"
						}`}>
						All
					</button>
				</div>
			</div>

			<div className="space-y-2 text-sm min-w-0">
				{/* Total Cost */}
				<div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-1">
					<span className="text-vscode-descriptionForeground break-words">TOTAL COST:</span>
					<span className="text-vscode-foreground font-mono font-semibold">${totalCost.toFixed(2)}</span>
				</div>

				{/* Total Tokens */}
				<div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-1">
					<span className="text-vscode-descriptionForeground break-words">TOTAL TOKENS:</span>
					<div className="text-vscode-foreground font-mono text-xs flex-wrap">
						<div className="flex items-center gap-1 flex-wrap">
							<span className="text-vscode-descriptionForeground">INPUT</span>
							<span className="font-semibold">{totalInputTokens.toLocaleString()}</span>
							<span className="text-vscode-descriptionForeground">|</span>
							<span className="text-vscode-descriptionForeground">OUTPUT</span>
							<span className="font-semibold">{totalOutputTokens.toLocaleString()}</span>
						</div>
					</div>
				</div>

				{/* Cache Tokens */}
				{totalCacheTokens > 0 && (
					<div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-1">
						<span className="text-vscode-descriptionForeground break-words">CACHE TOTAL:</span>
						<div className="text-vscode-foreground font-mono text-xs">
							<div className="flex items-center gap-1 flex-wrap">
								<span className="text-vscode-descriptionForeground">INPUT</span>
								<span className="font-semibold">{totalCacheWrites.toLocaleString()}</span>
								<span className="text-vscode-descriptionForeground">|</span>
								<span className="text-vscode-descriptionForeground">OUTPUT</span>
								<span className="font-semibold">{totalCacheReads.toLocaleString()}</span>
							</div>
						</div>
					</div>
				)}

				{/* Mode Breakdown */}
				{sortedModes.length > 0 && (
					<div className="mt-3 pt-2 border-t border-vscode-panel-border">
						<div className="text-vscode-descriptionForeground text-xs mb-2 break-words">
							TOTAL COST & TOKEN Breakdown by Mode:
						</div>
						<div className="space-y-2 ml-2">
							{sortedModes.map(([mode, data]) => {
								const modeData = data as {
									totalCost: number
									totalInputTokens: number
									totalOutputTokens: number
									totalCacheWrites: number
									totalCacheReads: number
									taskCount: number
								}
								return (
									<div key={mode} className="text-xs min-w-0">
										<div className="flex flex-col sm:flex-row sm:justify-between gap-1 mb-1">
											<span className="text-vscode-descriptionForeground capitalize break-words">
												{mode.replace(/([A-Z])/g, " $1").trim()}:
											</span>
											<div className="text-vscode-foreground font-mono flex items-center gap-1 flex-wrap">
												<span className="font-semibold">${modeData.totalCost.toFixed(2)}</span>
												<span className="text-vscode-descriptionForeground">-</span>
												<span className="text-vscode-descriptionForeground">INPUT</span>
												<span className="font-semibold">
													{modeData.totalInputTokens.toLocaleString()}
												</span>
												<span className="text-vscode-descriptionForeground">|</span>
												<span className="text-vscode-descriptionForeground">OUTPUT</span>
												<span className="font-semibold">
													{modeData.totalOutputTokens.toLocaleString()}
												</span>
											</div>
										</div>
										{/* Cache breakdown for mode */}
										{(modeData.totalCacheWrites > 0 || modeData.totalCacheReads > 0) && (
											<div className="ml-4 text-vscode-descriptionForeground font-mono text-xs">
												<div className="flex items-center gap-1 flex-wrap">
													<span className="text-vscode-descriptionForeground">
														CACHE INPUT
													</span>
													<span className="font-semibold">
														{modeData.totalCacheWrites.toLocaleString()}
													</span>
													<span className="text-vscode-descriptionForeground">|</span>
													<span className="text-vscode-descriptionForeground">
														CACHE OUTPUT
													</span>
													<span className="font-semibold">
														{modeData.totalCacheReads.toLocaleString()}
													</span>
												</div>
											</div>
										)}
									</div>
								)
							})}
						</div>
					</div>
				)}
			</div>
		</div>
	)
}

export default CostSummary
