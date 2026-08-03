import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { Request, Response, NextFunction } from 'express';
import { ApiError } from './errors';
import { env } from './env';

const uploadDir = env.uploadDir;
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

/** Best-effort removal of an uploaded file by its public URL (e.g. /uploads/x.png). */
export function removeUploadedFile(imageUrl: string | null | undefined): void {
  if (!imageUrl || !imageUrl.startsWith('/uploads/')) return;
  const fileName = path.basename(imageUrl);
  if (!fileName) return;
  fs.unlink(path.join(uploadDir, fileName), () => {});
}

/**
 * Place directly after multer: if the rest of the request fails (validation,
 * duplicate, DB error), the just-uploaded file is removed so failed uploads
 * never leak junk into the uploads directory.
 */
export function discardFailedUploads(req: Request, res: Response, next: NextFunction) {
  res.on('finish', () => {
    const file = (req as Request & { file?: Express.Multer.File }).file;
    if (file && res.statusCode >= 400) {
      fs.unlink(file.path, () => {});
    }
  });
  next();
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, uploadDir);
  },
  filename: (_req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
    const ext = path.extname(file.originalname);
    cb(null, `product-${uniqueSuffix}${ext}`);
  },
});

const fileFilter = (_req: any, file: Express.Multer.File, cb: multer.FileFilterCallback) => {
  const allowedTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/jpg'];
  if (allowedTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new ApiError(400, 'Only JPEG, PNG, and WebP images are allowed'));
  }
};

export const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: env.maxFileSize },
});
