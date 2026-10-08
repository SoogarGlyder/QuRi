import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export default function Home() {
  return (
    <main className="min-h-screen bg-slate-100 flex flex-col items-center justify-center p-6">
      <div className="max-w-xl w-full text-center space-y-6">
        <h1 className="text-5xl font-black uppercase tracking-tight text-slate-900 drop-shadow-md">
          Selamat Datang di QuRi 🚀
        </h1>
        <p className="text-lg font-medium text-slate-700">
          Platform pembelajaran modern, berani, dan tanpa basa-basi.
        </p>

        <Card className="mt-8 bg-white">
          <CardHeader>
            <CardTitle className="text-2xl font-bold">Mulai Belajar Hari Ini</CardTitle>
            <CardDescription className="text-base font-semibold text-slate-600">
              Pilih dari ratusan kelas interaktif.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-slate-800 font-medium">
              QuRi dibangun dengan Next.js, MongoDB, dan desain Neobrutalism. Siap untuk menjelajahi materi baru?
            </p>
          </CardContent>
          <CardFooter className="flex justify-center gap-4">
            <Button size="lg" className="text-lg font-bold">
              Daftar Sekarang
            </Button>
            <Button size="lg" variant="secondary" className="text-lg font-bold">
              Lihat Kelas
            </Button>
          </CardFooter>
        </Card>
      </div>
    </main>
  );
}