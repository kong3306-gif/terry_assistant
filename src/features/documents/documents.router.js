import express from "express";
import multer from "multer";
import path from "path";
import { processDocument } from "./documents.service.js";

const router = express.Router();

/* =========================
   업로드 저장 설정
========================= */

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, "uploads/");
  },
  filename: (req, file, cb) => {

    const ext = path.extname(file.originalname);
    const name = path.basename(file.originalname, ext);

    cb(null, Date.now() + "_" + name + ext);
  }
});

const upload = multer({ storage });

/* =========================
   문서 업로드 API
========================= */

router.post("/upload", upload.single("document"), async (req, res) => {

  try {

    if (!req.file) {
      return res.status(400).json({
        ok: false,
        error: "FILE_NOT_FOUND"
      });
    }

    await processDocument(req.file.path);

    res.json({
      ok: true,
      name: req.file.originalname
    });

  } catch (err) {

    console.error(err);

    res.status(500).json({
      ok: false
    });

  }

});

export default router;