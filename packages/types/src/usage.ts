import { z } from "zod"

/**
 * Persistent Usage Tracking
 */

export const persistentUsageItemSchema = z.object({
	taskId: z.string(),
	taskModes: z.array(z.string()),
	taskCost: z.number(),
	taskInputToken: z.number(),
	taskOutputToken: z.number(),
	taskInputCache: z.number().default(0),
	taskOutputCache: z.number().default(0),
	taskState: z.enum(["active", "completed", "deleted"]),
	taskWorkspace: z.string(),
	taskUpdatedAt: z.string(), // ISO timestamp
})

export type PersistentUsageItem = z.infer<typeof persistentUsageItemSchema>

export const persistentUsageStorageSchema = z.object({
	version: z.string().default("1.0.0"),
	lastUpdated: z.string(), // ISO timestamp
	tasks: z.array(persistentUsageItemSchema),
})

export type PersistentUsageStorage = z.infer<typeof persistentUsageStorageSchema>
