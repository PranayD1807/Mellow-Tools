import express from "express";
import {
    createDiaryEntry,
    getAllDiaryEntries,
    getDiaryEntry,
    updateDiaryEntry,
    deleteDiaryEntry,
    bulkUpdateDiaryEntries,
    getDiaryCalendar,
} from "../controllers/diary.controller.js";

const router = express.Router();

/**
 * @swagger
 * tags:
 *   name: Diary
 *   description: Diary Entry Management
 */

/**
 * @swagger
 * /diary/calendar:
 *   get:
 *     summary: Get monthly calendar summary of diary entries
 *     tags: [Diary]
 *     parameters:
 *       - in: query
 *         name: year
 *         required: true
 *         schema:
 *           type: integer
 *         description: Four-digit year (YYYY)
 *       - in: query
 *         name: month
 *         required: true
 *         schema:
 *           type: integer
 *         description: Month number (1-12)
 *       - in: query
 *         name: tags
 *         schema:
 *           type: string
 *         description: Comma-separated DiaryTag IDs to filter by
 *     responses:
 *       200:
 *         description: Monthly per-day diary summary ({ date, count, tagIds })
 *       400:
 *         description: Invalid year, month, or tag ID
 */
router.get("/calendar", getDiaryCalendar);

/**
 * @swagger
 * /diary/bulk-update:
 *   patch:
 *     summary: Bulk update multiple diary entries
 *     tags: [Diary]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - updates
 *             properties:
 *               updates:
 *                 type: array
 *                 items:
 *                   type: object
 *                   properties:
 *                     id:
 *                       type: string
 *                     data:
 *                       type: object
 *     responses:
 *       200:
 *         description: Diary entries updated successfully
 *       400:
 *         description: Bad request
 */
router.patch("/bulk-update", bulkUpdateDiaryEntries);

/**
 * @swagger
 * /diary:
 *   get:
 *     summary: Get all diary entries for the authenticated user
 *     tags: [Diary]
 *     parameters:
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *       - in: query
 *         name: sort
 *         schema:
 *           type: string
 *       - in: query
 *         name: tags[in]
 *         schema:
 *           type: string
 *       - in: query
 *         name: entryDate[gte]
 *         schema:
 *           type: string
 *       - in: query
 *         name: entryDate[lte]
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: List of diary entries
 *   post:
 *     summary: Create a new diary entry
 *     tags: [Diary]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - content
 *             properties:
 *               title:
 *                 type: string
 *               content:
 *                 type: string
 *               entryDate:
 *                 type: string
 *               tags:
 *                 type: array
 *                 items:
 *                   type: string
 *               isFavorite:
 *                 type: boolean
 *               mood:
 *                 type: string
 *     responses:
 *       201:
 *         description: Diary entry created successfully
 */
router
    .route("/")
    .get(getAllDiaryEntries)
    .post(createDiaryEntry);

/**
 * @swagger
 * /diary/{id}:
 *   get:
 *     summary: Get a diary entry by ID
 *     tags: [Diary]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Diary entry details
 *       404:
 *         description: Diary entry not found
 *   patch:
 *     summary: Update a diary entry
 *     tags: [Diary]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Diary entry updated
 *   delete:
 *     summary: Delete a diary entry
 *     tags: [Diary]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       204:
 *         description: Diary entry deleted
 */
router
    .route("/:id")
    .get(getDiaryEntry)
    .patch(updateDiaryEntry)
    .delete(deleteDiaryEntry);

export default router;
