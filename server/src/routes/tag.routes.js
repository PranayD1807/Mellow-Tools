import { Router } from "express";
import {
    createTag,
    deleteTag,
    getAllTags,
    getTag,
    updateTag,
    bulkUpdateTags,
} from "../controllers/tag.controller.js";

const router = Router();

/**
 * @swagger
 * tags:
 *   name: Tags
 *   description: Tag Management
 */

/**
 * @swagger
 * /tags/bulk-update:
 *   patch:
 *     summary: Bulk update multiple tags
 *     tags: [Tags]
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
 *         description: Updated successfully
 *       400:
 *         description: Bad Request
 */
router.patch("/bulk-update", bulkUpdateTags);

/**
 * @swagger
 * /tags:
 *   get:
 *     summary: Get all tags for the authenticated user
 *     tags: [Tags]
 *     responses:
 *       200:
 *         description: List of tags
 *   post:
 *     summary: Create a new tag
 *     tags: [Tags]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - name
 *             properties:
 *               name:
 *                 type: string
 *               color:
 *                 type: string
 *     responses:
 *       201:
 *         description: Tag created
 */
router
    .route("/")
    .get(getAllTags)
    .post(createTag);

/**
 * @swagger
 * /tags/{id}:
 *   get:
 *     summary: Get a tag by ID
 *     tags: [Tags]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Tag details
 *       404:
 *         description: Not found
 *   patch:
 *     summary: Update a tag
 *     tags: [Tags]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               name:
 *                 type: string
 *               color:
 *                 type: string
 *     responses:
 *       200:
 *         description: Tag updated
 *   delete:
 *     summary: Delete a tag and remove it from associated items
 *     tags: [Tags]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       204:
 *         description: Tag deleted
 */
router
    .route("/:id")
    .get(getTag)
    .patch(updateTag)
    .delete(deleteTag);

export default router;
