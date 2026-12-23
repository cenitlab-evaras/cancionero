import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import { COLOR_BARRA, COOKIE_TEMA, esTema, type Tema } from "./componentes/tema";
import { Archivo, Atkinson_Hyperlegible_Next, JetBrains_Mono } from "next/font/google";
import AperturaCantoral from "./componentes/apertura-cantoral";
import { ProveedorFeedback } from "./componentes/feedback/disparador-feedback";
import "./globals.css";
import { NOMBRE_APP } from "@/lib/marca";

/**
 * Tres familias, cada una con un trabajo (DESIGN.md · Typography):
 *
 * Atkinson Hyperlegible Next para la interfaz. Se diseñó para personas con baja
 * visión: distingue l / I / 1 y b / 6, que en una sans neutra se confunden. En
 * el coro hay alguien que ve poco, y la regla es que la app entera le sirva,
 * no solo la vista de lectura.
 *
 * Archivo para los títulos de pantalla, de canto y de misa (dirección
 * Escenario, 2026-12-16): sans de peso alto, directa y de escena. Tomó el
 * lugar de Source Serif 4; Atkinson sigue siendo la interfaz y el cuerpo.
 *
 * JetBrains Mono para el cifrado: ancho de carácter estable en 0.6em, que es lo
 * que sostiene la alineación de los acordes sobre la letra (`cifrado.tsx`
 * calcula con ese ancho, así que no se cambia sin cambiar ese número).
 */
const atkinson = Atkinson_Hyperlegible_Next({
  variable: "--fuente-interfaz",
  subsets: ["latin"],
  display: "swap",
});

const archivo = Archivo({
  variable: "--fuente-display",
  subsets: ["latin"],
  display: "swap",
});

const jetbrains = JetBrains_Mono({
  variable: "--fuente-cifrado",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: NOMBRE_APP,
  description: "El repertorio de tu coro, en tu teléfono.",
  // Agregada a la pantalla de inicio del iPhone, se abre como app (sin la
  // barra de Safari) y con este nombre bajo el ícono (`apple-icon.png`).
  appleWebApp: { capable: true, title: NOMBRE_APP },
};

/** El tema elegido con el sol y la luna (2026-10-17); sin elegir, el oscuro. */
async function temaElegido(): Promise<Tema> {
  const valor = (await cookies()).get(COOKIE_TEMA)?.value;
  return esTema(valor) ? valor : "oscuro";
}

export async function generateViewport(): Promise<Viewport> {
  // La barra del navegador en el color del fondo: en el oscuro, una franja
  // blanca arriba es un foco de luz en la cara al tocar de pie. Metadata no
  // acepta variables CSS, por eso el color va repetido en `tema.ts`.
  const tema = await temaElegido();
  return { themeColor: COLOR_BARRA[tema], colorScheme: tema === "claro" ? "light" : "dark" };
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const tema = await temaElegido();
  return (
    <html
      lang="es"
      data-tema={tema}
      className={`${atkinson.variable} ${archivo.variable} ${jetbrains.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <AperturaCantoral />
        {/* Los comentarios con captura (2026-12-22): el proveedor no emite DOM
            alrededor de la página, así <main> sigue siendo hijo flex del body. */}
        <ProveedorFeedback>{children}</ProveedorFeedback>
      </body>
    </html>
  );
}
