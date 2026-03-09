import express from "express";
import { createReminderRepository } from "./reminder.repository.js";
import { createReminderService } from "./reminder.service.js";
import { createReminderController } from "./reminder.controller.js";

export function createReminderRoutes(opts = {}) {
  const router = express.Router();

  const repo = createReminderRepository(opts.storagePath);
  const service = createReminderService(repo);
  const controller = createReminderController(service);

  router.get("/", controller.list);
  router.post("/", controller.add);
  router.delete("/:id", controller.remove);

  // 디버그/트리거용
  router.get("/due_now", controller.dueNow);
  router.patch("/:id/fired", controller.fired);
  router.patch("/fired/clear", controller.clearFired);

  return router;
}