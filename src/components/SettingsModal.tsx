import React, { useRef, useState } from 'react';
import {
  Download,
  Upload,
  X,
  RotateCcw,
  Rss,
  CheckCircle2,
  AlertCircle,
  Smartphone,
} from 'lucide-react';
import { PodcastSubscription } from '../types/podcast';
import { generateOPML, parseOPML, RECOMMENDED_PODCASTS } from '../utils/storage';
import { usePWAInstall } from '../utils/usePWAInstall';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  subscriptions: PodcastSubscription[];
  onImportFeeds: (feeds: Array<{ title: string; feedUrl: string }>) => Promise<number>;
  onRestoreRecommended: () => void;
  onAddManualRss: (url: string) => Promise<void>;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  onClose,
  subscriptions,
  onImportFeeds,
  onRestoreRecommended,
  onAddManualRss,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [manualRssUrl, setManualRssUrl] = useState('');
  const [statusMessage, setStatusMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSInstructions, setShowIOSInstructions] = useState(false);

  if (!isOpen) return null;

  const handleExportOPML = () => {
    const xml = generateOPML(subscriptions);
    const blob = new Blob([xml], { type: 'text/x-opml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'audiocar_podcasts.opml';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setStatusMessage({
      type: 'success',
      text: `Copia OPML exportada con ${subscriptions.length} podcasts (audiocar_podcasts.opml).`,
    });
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsProcessing(true);
    setStatusMessage(null);

    try {
      const text = await file.text();
      const parsedFeeds = parseOPML(text);
      if (parsedFeeds.length === 0) {
        setStatusMessage({
          type: 'error',
          text: 'El archivo OPML no contiene feeds RSS válidos.',
        });
      } else {
        const addedCount = await onImportFeeds(parsedFeeds);
        setStatusMessage({
          type: 'success',
          text: `Importación completada: ${addedCount} nuevos podcasts añadidos de ${parsedFeeds.length} encontrados.`,
        });
      }
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Error al leer el archivo OPML.',
      });
    } finally {
      setIsProcessing(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleAddManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanUrl = manualRssUrl.trim();
    if (!cleanUrl) return;
    setIsProcessing(true);
    setStatusMessage(null);
    try {
      await onAddManualRss(cleanUrl);
      setManualRssUrl('');
      setStatusMessage({
        type: 'success',
        text: 'Feed RSS añadido y sincronizado correctamente.',
      });
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'No se pudo validar el feed RSS.',
      });
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/70 backdrop-blur-sm p-0 md:p-6"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl max-h-[90vh] flex flex-col rounded-t-3xl md:rounded-3xl bg-[#FFFFFF] dark:bg-[#1C1E22] border border-[#D1D5DB] dark:border-[#2A2D34] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 py-5 border-b border-[#D1D5DB] dark:border-[#2A2D34]">
          <div>
            <h2 className="text-lg font-bold text-[#111827] dark:text-[#F3F4F6]">
              Ajustes, RSS y Copias OPML
            </h2>
            <p className="text-xs text-[#4B5563] dark:text-[#9CA3AF] mt-0.5">
              Persistencia 100% local en navegador · Sin cuenta ni base de datos
            </p>
          </div>
          <button
            onClick={onClose}
            aria-label="Cerrar ajustes"
            className="min-w-[48px] min-h-[48px] rounded-xl flex items-center justify-center text-[#4B5563] dark:text-[#9CA3AF] hover:bg-[#F2F4F7] dark:hover:bg-[#2A2D34] transition-colors"
          >
            <X size={22} />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-6">
          {statusMessage && (
            <div
              className={`p-4 rounded-2xl border flex items-start gap-3 text-sm ${
                statusMessage.type === 'success'
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                  : 'bg-red-500/10 border-red-500/30 text-red-700 dark:text-red-300'
              }`}
            >
              {statusMessage.type === 'success' ? (
                <CheckCircle2 size={18} className="shrink-0 mt-0.5" />
              ) : (
                <AlertCircle size={18} className="shrink-0 mt-0.5" />
              )}
              <span>{statusMessage.text}</span>
            </div>
          )}

          {/* Copias de Seguridad OPML */}
          <div className="space-y-3">
            <h3 className="text-sm font-bold text-[#111827] dark:text-[#F3F4F6]">
              Copia de Seguridad OPML ({subscriptions.length} suscripciones)
            </h3>
            <p className="text-xs text-[#4B5563] dark:text-[#9CA3AF]">
              Exporta tus suscripciones a un archivo <span className="font-mono">audiocar_podcasts.opml</span> o importa tu biblioteca desde Apple Podcasts, Pocket Casts, AntennaPod o iVoox.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <button
                onClick={handleExportOPML}
                disabled={subscriptions.length === 0}
                className="min-h-[54px] px-4 rounded-2xl bg-[#0066CC] dark:bg-[#4DA8FF] text-white dark:text-[#121316] font-semibold text-sm flex items-center justify-center gap-2.5 hover:opacity-95 disabled:opacity-40 transition whitespace-nowrap"
              >
                <Download size={18} />
                <span>Exportar OPML</span>
              </button>

              <button
                onClick={() => fileInputRef.current?.click()}
                disabled={isProcessing}
                className="min-h-[54px] px-4 rounded-2xl bg-[#F2F4F7] dark:bg-[#121316] border border-[#D1D5DB] dark:border-[#2A2D34] text-[#111827] dark:text-[#F3F4F6] font-semibold text-sm flex items-center justify-center gap-2.5 hover:border-[#0066CC] dark:hover:border-[#4DA8FF] transition whitespace-nowrap"
              >
                <Upload size={18} />
                <span>{isProcessing ? 'Importando...' : 'Importar OPML'}</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".opml,.xml,text/xml,application/xml"
                onChange={handleFileChange}
                className="hidden"
              />
            </div>
          </div>

          {/* Añadir Feed RSS Manual */}
          <form onSubmit={handleAddManualSubmit} className="space-y-3 pt-4 border-t border-[#D1D5DB] dark:border-[#2A2D34]">
            <h3 className="text-sm font-bold text-[#111827] dark:text-[#F3F4F6] flex items-center gap-2">
              <Rss size={16} className="text-[#0066CC] dark:text-[#4DA8FF]" />
              <span>Añadir Feed RSS Manual</span>
            </h3>
            <p className="text-xs text-[#4B5563] dark:text-[#9CA3AF]">
              Pega directamente cualquier URL de feed XML/RSS (compatible con feeds de iVoox, Substack, Patreon o servidores independientes).
            </p>
            <div className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="url"
                value={manualRssUrl}
                onChange={(e) => setManualRssUrl(e.target.value)}
                placeholder="https://feeds.megaphone.fm/..."
                required
                className="flex-1 min-h-[52px] px-4 rounded-2xl bg-[#F2F4F7] dark:bg-[#121316] border border-[#D1D5DB] dark:border-[#2A2D34] text-sm text-[#111827] dark:text-[#F3F4F6] placeholder-[#4B5563]/60 dark:placeholder-[#9CA3AF]/60 focus:outline-none focus:border-[#0066CC] dark:focus:border-[#4DA8FF]"
              />
              <button
                type="submit"
                disabled={isProcessing || !manualRssUrl.trim()}
                className="min-h-[52px] px-5 rounded-2xl bg-[#111827] dark:bg-[#F3F4F6] text-white dark:text-[#121316] font-semibold text-sm hover:opacity-90 disabled:opacity-40 transition whitespace-nowrap shrink-0"
              >
                {isProcessing ? 'Validando...' : 'Suscribir RSS'}
              </button>
            </div>
          </form>

          {/* Instalación PWA / Pantalla de Inicio */}
          {!isInstalled && (isInstallable || isIOS) && (
            <div className="space-y-3 pt-4 border-t border-[#D1D5DB] dark:border-[#2A2D34]">
              <h3 className="text-sm font-bold text-[#111827] dark:text-[#F3F4F6] flex items-center gap-2">
                <Smartphone size={16} className="text-[#0066CC] dark:text-[#4DA8FF]" />
                <span>Instalar Web App (PWA)</span>
              </h3>
              {isInstallable ? (
                <button
                  onClick={install}
                  className="w-full min-h-[52px] px-4 rounded-2xl bg-[#0066CC]/15 dark:bg-[#4DA8FF]/15 text-[#0066CC] dark:text-[#4DA8FF] font-semibold text-sm flex items-center justify-center gap-2 hover:bg-[#0066CC]/25 transition"
                >
                  <Smartphone size={18} />
                  <span>Instalar AudioCar Podcasts en este dispositivo</span>
                </button>
              ) : (
                <div>
                  <button
                    onClick={() => setShowIOSInstructions(!showIOSInstructions)}
                    className="w-full min-h-[52px] px-4 rounded-2xl bg-[#F2F4F7] dark:bg-[#121316] border border-[#D1D5DB] dark:border-[#2A2D34] text-sm font-semibold text-[#111827] dark:text-[#F3F4F6]"
                  >
                    Cómo instalar en iPhone / iPad
                  </button>
                  {showIOSInstructions && (
                    <p className="mt-2 text-xs text-[#4B5563] dark:text-[#9CA3AF] p-3 rounded-xl bg-[#F2F4F7] dark:bg-[#121316]">
                      1. Pulsa el botón <strong>Compartir</strong> en la barra de Safari.<br />
                      2. Selecciona <strong>Añadir a pantalla de inicio</strong>.
                    </p>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Restaurar Pack Inicial */}
          <div className="pt-4 border-t border-[#D1D5DB] dark:border-[#2A2D34] flex items-center justify-between gap-4">
            <div className="text-xs text-[#4B5563] dark:text-[#9CA3AF]">
              ¿Quieres restaurar los {RECOMMENDED_PODCASTS.length} podcasts recomendados de ejemplo?
            </div>
            <button
              onClick={() => {
                onRestoreRecommended();
                setStatusMessage({
                  type: 'success',
                  text: 'Podcasts recomendados añadidos a tu biblioteca.',
                });
              }}
              className="min-h-[44px] px-3.5 rounded-xl border border-[#D1D5DB] dark:border-[#2A2D34] text-xs font-semibold text-[#111827] dark:text-[#F3F4F6] hover:bg-[#F2F4F7] dark:hover:bg-[#121316] flex items-center gap-1.5 whitespace-nowrap shrink-0 transition"
            >
              <RotateCcw size={14} />
              <span>Cargar sugeridos</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
