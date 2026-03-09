import express from "express";
import { weatherController } from "./weather.controller.js";

const router = express.Router();

// POST /api/weather  { message: "...", mode: "now|tomorrow|week" }
router.post("/", weatherController);

export default router;
