#!/usr/bin/env bash
# Hitung tanda masalah per berkas UI. Hanya membaca, tidak mengubah apa pun.
DIRS="src/app src/components"

count() { grep -rIn --include=*.ts --include=*.tsx -E "$1" $DIRS | cut -d: -f1 | sort | uniq -c | sort -rn | head -"${2:-15}"; }

echo "== style inline (prinsip: tanpa inline style)";           count 'style=\{\{'
echo "== dangerouslySetInnerHTML";                              count 'dangerouslySetInnerHTML'
echo "== iframe";                                               count '<iframe'
echo "== penyimpanan browser";                                  count 'localStorage|sessionStorage'
echo "== any";                                                  count '(: any\b|as any\b|<any>)'
echo "== eslint-disable / ts-ignore";                           count 'eslint-disable|@ts-ignore|@ts-expect-error'
echo "== useEffect (indikasi pengambilan data di klien)";       count 'useEffect\(' 20
echo "== setInterval / setTimeout";                             count 'setInterval|setTimeout'
echo "== impor aksi server";                                    count 'from "@/features/[^"]*action"'
echo "== impor model atau repository langsung dari komponen";   count 'from "@/features/[^"]*(model|repository)"'
echo "== nama lama (aksi dan tipe)"
count 'processTeacherClockInOut|processManualAttendance|saveJournal\b|Action\(|simpanAkun|hapusAkun|ambilSemua|getQuizBank|getAllQuizBanks'
echo "== kata Indonesia pada identifier (daftar awal)"
count '\b(isAktif|judul|mapel|soal|jadwalId|jenisKuis|kodeCabang|durasiMenit|namaPembuat|pembuatId|adaKuis|tersimpan|tipeSoal|kunciJawaban|bobotExp|pembahasan|studentIdNumber|homeroomClasses|badgeCollection|clockInTime|statsKonsul|riwayatKonsul)\b' 25
echo "== berkas terbesar"
find $DIRS -name '*.ts*' -print0 | xargs -0 wc -l | sort -rn | head -15