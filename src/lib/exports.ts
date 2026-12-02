import { jsPDF } from 'jspdf';
import * as XLSX from 'xlsx';
import { AnalyticsPayload, UserProfile, UserSchedule } from '../types';
import { PILLAR_META, formatRupiah } from './assets';

export function exportScheduleToPDF(user: UserProfile, schedule: UserSchedule) {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 38;
  const contentWidth = pageWidth - margin * 2;
  let y = 42;

  // Warm Oatmeal Canvas
  doc.setFillColor(251, 249, 245);
  doc.rect(0, 0, pageWidth, pageHeight, 'F');

  // Olive Header Banner
  doc.setFillColor(86, 100, 43);
  doc.roundedRect(margin, y, contentWidth, 68, 12, 12, 'F');
  doc.setTextColor(217, 234, 163);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text(schedule.header_tag.toUpperCase(), margin + 18, y + 20);

  doc.setTextColor(255, 255, 255);
  doc.setFont('times', 'bold');
  doc.setFontSize(22);
  doc.text(schedule.title, margin + 18, y + 43);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(`${schedule.subtitle}   ·   @${user.username}`, margin + 18, y + 58);

  y += 84;

  // 4-Pillar Daily Schedule Grid (2x2 cards)
  const colW = (contentWidth - 14) / 2;

  // Card 1: Pola Makan (Olive)
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(228, 226, 222);
  doc.roundedRect(margin, y, colW, 142, 10, 10, 'FD');
  doc.setFillColor(217, 234, 163);
  doc.roundedRect(margin + 12, y + 12, 76, 18, 9, 9, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(22, 31, 0);
  doc.text('POLA MAKAN', margin + 22, y + 24);

  let my = y + 46;
  schedule.meal_slots.slice(0, 5).forEach((m) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(86, 100, 43);
    doc.text(m.time, margin + 14, my);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(27, 28, 26);
    doc.text(m.title, margin + 52, my, { maxWidth: colW - 66 });
    my += 18;
  });

  // Card 2: Minum Air Putih (Stone + Olive)
  const rx = margin + colW + 14;
  doc.setFillColor(255, 255, 255);
  doc.roundedRect(rx, y, colW, 142, 10, 10, 'FD');
  doc.setFillColor(238, 243, 223);
  doc.roundedRect(rx + 12, y + 12, 82, 18, 9, 9, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(62, 76, 22);
  doc.text('MINUM AIR', rx + 22, y + 24);

  let wy = y + 46;
  schedule.water_slots.slice(0, 5).forEach((w) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(86, 100, 43);
    doc.text(w.time, rx + 14, wy);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(27, 28, 26);
    doc.text(`${w.amountMl} ml`, rx + 52, wy);
    wy += 18;
  });

  y += 156;

  // Mid Section: Olahraga Mingguan (Stone card)
  doc.setFillColor(245, 243, 239);
  doc.roundedRect(margin, y, contentWidth, 215, 12, 12, 'F');

  doc.setFont('times', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(27, 28, 26);
  doc.text('Jadwal Olahraga Mingguan', margin + 16, y + 24);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(180, 83, 9);
  doc.text(schedule.weekly_plan.warmupNote, pageWidth - margin - 16, y + 24, { align: 'right' });

  const dayWidth = (contentWidth - 32 - 24) / 4;
  schedule.weekly_plan.days.slice(0, 7).forEach((d, idx) => {
    const col = idx % 4;
    const row = Math.floor(idx / 4);
    const dx = margin + 16 + col * (dayWidth + 8);
    const dy = y + 36 + row * 42;
    doc.setFillColor(255, 255, 255);
    doc.roundedRect(dx, dy, dayWidth, 34, 7, 7, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(86, 100, 43);
    doc.text(d.day, dx + 8, dy + 13);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(27, 28, 26);
    doc.text(d.activity, dx + 8, dy + 25, { maxWidth: dayWidth - 16 });
  });

  // Gerakan Dasar strip
  const exW = (contentWidth - 32 - 24) / 4;
  schedule.exercises.slice(0, 4).forEach((ex, idx) => {
    const exX = margin + 16 + idx * (exW + 8);
    const exY = y + 128;
    doc.setFillColor(255, 255, 255);
    doc.roundedRect(exX, exY, exW, 72, 7, 7, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(27, 28, 26);
    doc.text(ex.name, exX + 8, exY + 16);
    doc.setFontSize(8);
    doc.setTextColor(180, 83, 9);
    doc.text(ex.reps, exX + 8, exY + 29);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(70, 72, 60);
    doc.text(ex.description, exX + 8, exY + 42, { maxWidth: exW - 16 });
  });

  y += 232;

  // Bottom Row: Tidur & Peregangan + Pengingat Utama
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(228, 226, 222);
  doc.roundedRect(margin, y, colW, 118, 10, 10, 'FD');

  doc.setFillColor(255, 215, 239);
  doc.roundedRect(margin + 12, y + 12, 112, 18, 9, 9, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 14, 56);
  doc.text(`TIDUR · ${schedule.sleep_slot.time}`, margin + 20, y + 24);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(27, 28, 26);
  doc.text(schedule.sleep_slot.label, margin + 14, y + 46);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(86, 100, 43);
  doc.text('Peregangan:', margin + 14, y + 66);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(70, 72, 60);
  doc.text(
    schedule.stretches.map((s) => `${s.title} (${s.detail})`).join(' · '),
    margin + 14,
    y + 80,
    { maxWidth: colW - 28 }
  );

  // Right bottom: Pengingat Utama (Terracotta/Maple warm box)
  doc.setFillColor(254, 243, 199);
  doc.roundedRect(rx, y, colW, 118, 10, 10, 'F');
  doc.setFont('times', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(120, 53, 15);
  doc.text(schedule.stomach_tips_title, rx + 14, y + 24);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(27, 28, 26);
  let ty = y + 44;
  schedule.stomach_tips.slice(0, 4).forEach((tip) => {
    doc.text(`• ${tip}`, rx + 14, ty, { maxWidth: colW - 28 });
    ty += 16;
  });

  y += 144;
  doc.setFont('times', 'italic');
  doc.setFontSize(11);
  doc.setTextColor(86, 100, 43);
  doc.text(schedule.motto, pageWidth / 2, y, { align: 'center' });

  doc.save(`HarvestingHealth_Jadwal_${user.username}.pdf`);
}

export function exportAnalyticsToPDF(
  user: UserProfile,
  analytics: AnalyticsPayload
) {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  let y = 48;

  // Header band
  doc.setFillColor(86, 100, 43); // #56642b olive
  doc.rect(40, y - 18, pageWidth - 80, 56, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('times', 'bold');
  doc.setFontSize(18);
  doc.text('Harvesting.Health — Laporan Analitik Kesehatan', 56, y + 6);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(
    `Akun: @${user.username}  |  Periode: ${analytics.period.toUpperCase()}  |  Dicetak: ${new Date().toLocaleDateString('id-ID')}`,
    56,
    y + 24
  );

  y += 64;
  doc.setTextColor(27, 28, 26);

  // Summary KPIs
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('Ringkasan Status Komitmen & Kesehatan', 40, y);
  y += 18;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  const kpiLines = [
    `Health Bar Saat Ini: ${user.health_bar}%   |   Streak Konsistensi: ${user.streak_days} Hari`,
    `Saldo Komitmen Tersisa: ${formatRupiah(user.commitment_deposit)}   |   Total Denda Virtual: ${formatRupiah(user.penalty_balance)}`,
    `Tabungan Sehat Terkumpul: ${formatRupiah(user.healthy_savings)}   |   Konsistensi Keseluruhan: ${analytics.summary.overallConsistency}%`,
    `Rata-rata Durasi Tidur: ${analytics.summary.avgSleepHours} Jam/malam   |   Rata-rata Aktivitas Fisik: ${analytics.summary.avgActiveMins} Menit/hari`,
  ];

  for (const line of kpiLines) {
    doc.text(line, 40, y);
    y += 16;
  }

  y += 10;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('Konsistensi Empat Pilar Kebiasaan', 40, y);
  y += 18;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(
    `Pola Makan: ${analytics.consistencyByPillar.diet}%   |   Olahraga: ${analytics.consistencyByPillar.exercise}%   |   Tidur: ${analytics.consistencyByPillar.sleep}%   |   Air Putih: ${analytics.consistencyByPillar.water}%`,
    40,
    y
  );

  y += 26;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('Riwayat Laporan Harian', 40, y);
  y += 16;

  // Table header
  doc.setFillColor(245, 243, 239);
  doc.rect(40, y - 12, pageWidth - 80, 20, 'F');
  doc.setFontSize(9);
  doc.text('Tanggal', 46, y);
  doc.text('Pilar', 115, y);
  doc.text('Judul Laporan', 195, y);
  doc.text('Metrik', 385, y);
  doc.text('Status', 465, y);
  y += 16;

  doc.setFont('helvetica', 'normal');
  if (analytics.reports.length === 0) {
    doc.text('Belum ada laporan harian tercatat pada periode ini.', 46, y);
  } else {
    for (const r of analytics.reports.slice(0, 24)) {
      if (y > 760) {
        doc.addPage();
        y = 48;
      }
      const pillarLabel = PILLAR_META[r.pillar]?.label || r.pillar;
      const statusLabel =
        r.status === 'verified'
          ? 'Terverifikasi'
          : r.status === 'rejected'
            ? 'Ditolak'
            : 'Menunggu';
      doc.text(String(r.report_date), 46, y);
      doc.text(pillarLabel.slice(0, 14), 115, y);
      doc.text(String(r.title).slice(0, 32), 195, y);
      doc.text(`${r.metric_value} ${r.metric_unit}`, 385, y);
      doc.text(statusLabel, 465, y);
      y += 16;
    }
  }

  doc.save(`HarvestingHealth_Laporan_${user.username}_${analytics.period}.pdf`);
}

export function exportAnalyticsToExcel(
  user: UserProfile,
  analytics: AnalyticsPayload
) {
  const summaryRows = [
    {
      Metrik: 'Username',
      Nilai: `@${user.username}`,
    },
    {
      Metrik: 'Periode Analitik',
      Nilai: analytics.period,
    },
    {
      Metrik: 'Health Bar (%)',
      Nilai: user.health_bar,
    },
    {
      Metrik: 'Streak Konsistensi (Hari)',
      Nilai: user.streak_days,
    },
    {
      Metrik: 'Akumulasi Denda Virtual (Rp)',
      Nilai: user.penalty_balance,
    },
    {
      Metrik: 'Tabungan Sehat Terkumpul (Rp)',
      Nilai: user.healthy_savings,
    },
    {
      Metrik: 'Sisa Deposit Komitmen (Rp)',
      Nilai: user.commitment_deposit,
    },
    {
      Metrik: 'Konsistensi Pola Makan (%)',
      Nilai: analytics.consistencyByPillar.diet,
    },
    {
      Metrik: 'Konsistensi Olahraga (%)',
      Nilai: analytics.consistencyByPillar.exercise,
    },
    {
      Metrik: 'Konsistensi Tidur (%)',
      Nilai: analytics.consistencyByPillar.sleep,
    },
    {
      Metrik: 'Konsistensi Air Putih (%)',
      Nilai: analytics.consistencyByPillar.water,
    },
  ];

  const reportRows = analytics.reports.map((r) => ({
    ID: r.id,
    Tanggal: r.report_date,
    Pilar: PILLAR_META[r.pillar]?.label || r.pillar,
    Judul: r.title,
    Nilai: r.metric_value,
    Satuan: r.metric_unit,
    Status_Verifikasi:
      r.status === 'verified'
        ? 'Terverifikasi'
        : r.status === 'rejected'
          ? 'Ditolak (Pelanggaran)'
          : 'Menunggu Verifikasi',
    Catatan: r.notes || '-',
  }));

  const txRows = analytics.transactions.map((t) => ({
    ID: t.id,
    Tanggal: t.created_at,
    Tipe: t.tx_type,
    Nominal_Rp: t.amount,
    Perubahan_Health_Bar: t.health_bar_delta,
    Streak_Sebelum: t.streak_before,
    Streak_Sesudah: t.streak_after,
    Keterangan: t.description,
  }));

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(summaryRows), 'Ringkasan');
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(reportRows.length ? reportRows : [{ Info: 'Belum ada laporan' }]),
    'Riwayat_Laporan'
  );
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(txRows.length ? txRows : [{ Info: 'Belum ada transaksi' }]),
    'Transaksi_Komitmen'
  );

  XLSX.writeFile(wb, `HarvestingHealth_${user.username}_${analytics.period}.xlsx`);
}
