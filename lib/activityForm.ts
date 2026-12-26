import type { NewActivityInput } from "../data/activity";
import { parseActivityDateTime } from "./deviceAccess";

export const activitySteps = ["Detail kegiatan", "Jadwal dan lokasi", "Cover dan kapasitas", "Ringkasan"];

export function validateStep(step: number, input: NewActivityInput, now = new Date()) {
  if (step === 0 || step === 3) {
    if (!input.title.trim()) return "Isi judul kegiatan.";
    if (!input.category.trim()) return "Pilih atau tulis kategori kegiatan.";
  }
  if (step === 1 || step === 3) {
    const date = parseActivityDateTime(input.date, input.time);
    if (!date) return "Pilih tanggal dan masukkan jam dalam format 24 jam, misalnya 09:30.";
    if (date <= now) return "Pilih tanggal dan jam yang akan datang.";
    const { latitude, longitude } = input;
    if (latitude == null || longitude == null || !Number.isFinite(latitude) ||
        !Number.isFinite(longitude) || Math.abs(latitude) > 90 || Math.abs(longitude) > 180) {
      return "Tentukan titik lokasi acara sebelum melanjutkan.";
    }
  }
  if ((step === 2 || step === 3) &&
      (!Number.isInteger(input.maxParticipants) || input.maxParticipants < 1 || input.maxParticipants > 2147483647)) {
    return "Isi kuota dengan bilangan bulat positif, termasuk penyelenggara.";
  }
  return null;
}
