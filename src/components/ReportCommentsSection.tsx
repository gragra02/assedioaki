import React, { useState } from 'react';
import { MessageSquare, Send, User as UserIcon, Lock, Heart, ShieldCheck, Globe } from 'lucide-react';
import { ReportComment, User } from '../types';
import { getClientIp, getSystemTimeZone, addAccessLog } from '../lib/accessLogs';

interface ReportCommentsSectionProps {
  reportId: string;
  comments?: ReportComment[];
  currentUser?: User | null;
  onAddComment: (reportId: string, comment: ReportComment) => Promise<true | string>;
}

export const ReportCommentsSection: React.FC<ReportCommentsSectionProps> = ({
  reportId,
  comments = [],
  currentUser,
  onAddComment
}) => {
  const [commentText, setCommentText] = useState('');
  const [authorName, setAuthorName] = useState(currentUser?.name || '');
  const [isAnonymous, setIsAnonymous] = useState(!currentUser || currentUser.isAnonymous);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [successMsg, setSuccessMsg] = useState(false);
  const [cooldownMsg, setCooldownMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentText.trim() || isSubmitting) return;
    setCooldownMsg(null);

    const lastRaw = localStorage.getItem('assedioaki_last_comment_submit_at');
    const lastAt = lastRaw ? Number(lastRaw) : 0;
    const cooldownMs = 15_000;
    if (Number.isFinite(lastAt) && lastAt > 0 && Date.now() - lastAt < cooldownMs) {
      const remaining = Math.ceil((cooldownMs - (Date.now() - lastAt)) / 1000);
      setCooldownMsg(`Aguarde ${remaining}s antes de enviar outro comentário.`);
      return;
    }

    setIsSubmitting(true);
    const clientIp = getClientIp();
    const clientTimeZone = getSystemTimeZone();

    const newComment: ReportComment = {
      id: 'cmt-' + Date.now() + '-' + Math.random().toString(36).substring(2, 6),
      reportId,
      authorName: isAnonymous ? 'Mulher em Apoio (Anônima)' : (authorName.trim() || 'Usuária Solidária'),
      isAnonymous,
      content: commentText.trim(),
      createdAt: new Date().toISOString(),
      ip: clientIp,
      timeZone: clientTimeZone
    };

    const result = await onAddComment(reportId, newComment);
    if (result !== true) {
      setCooldownMsg(result);
      setIsSubmitting(false);
      return;
    }

    addAccessLog(
      `Comentário Registrado na Denúncia #${reportId.replace(/^ASK-\d{4}-/, '')} (IP: ${clientIp})`,
      isAnonymous 
        ? `Usuária Anônima (Comentário #${reportId.replace(/^ASK-\d{4}-/, '')})` 
        : `${authorName.trim() || 'Usuária'} (Comentário)`,
      isAnonymous ? 'anonimo@assedioaki.com.br' : (currentUser?.email || 'usuario@assedioaki.com.br'),
      isAnonymous ? 'anonymous' : 'user',
      'sucesso'
    );

    localStorage.setItem('assedioaki_last_comment_submit_at', String(Date.now()));
    setCommentText('');
    setIsSubmitting(false);
    setSuccessMsg(true);
    setTimeout(() => setSuccessMsg(false), 3000);
  };

  const formatDate = (isoString: string) => {
    try {
      const d = new Date(isoString);
      return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    } catch {
      return isoString;
    }
  };

  return (
    <div className="bg-[#faf8fb] border border-[#e6dfee] rounded-xl p-4 space-y-3">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-[#efe9f4] pb-2">
        <div className="flex items-center gap-2">
          <MessageSquare className="w-4 h-4 text-[#5B3A7E]" aria-hidden="true" />
          <h4 className="text-sm font-semibold text-[#261d2e]">
            Palavras de apoio ({comments.length})
          </h4>
        </div>
        <span className="text-sm text-[#4f3461] bg-[#f3eef8] border border-[#ddd1ea] font-medium px-2.5 py-0.5 rounded-full flex items-center gap-1">
          <Heart className="w-3 h-3 text-[#b05c72]" aria-hidden="true" />
          <span>Escuta segura</span>
        </span>
      </div>

      {/* Comments List */}
      <div className="space-y-2.5 max-h-52 overflow-y-auto pr-1">
        {comments.length === 0 ? (
          <div className="py-4 text-center text-[#5a4e66] text-sm bg-white rounded-xl border border-dashed border-[#ddd1ea] p-3.5">
            <p className="font-semibold text-[#261d2e]">Ainda não há mensagens aqui.</p>
            <p className="text-sm text-[#5a4e66] mt-0.5">
              Se quiser, deixe uma palavra de acolhimento ou um cuidado sobre este lugar.
            </p>
          </div>
        ) : (
          comments.map((cmt) => (
            <div
              key={cmt.id}
              className="bg-white p-3 rounded-xl border border-[#efe9f4] space-y-1 text-sm"
            >
              <div className="flex flex-wrap items-center justify-between gap-1 text-sm min-w-0">
                <div className="flex items-center gap-1.5 font-semibold text-[#261d2e] min-w-0">
                  <div className="w-5 h-5 rounded-full bg-[#f3eef8] text-[#5B3A7E] flex items-center justify-center shrink-0">
                    {cmt.isAnonymous ? <Lock className="w-2.5 h-2.5" aria-hidden="true" /> : <UserIcon className="w-2.5 h-2.5" aria-hidden="true" />}
                  </div>
                  <span className="break-words min-w-0">{cmt.authorName}</span>
                  {cmt.isAnonymous && (
                    <span className="text-sm bg-[#faf8fb] text-[#5a4e66] border border-[#efe9f4] px-1.5 rounded font-normal">
                      Sem se identificar
                    </span>
                  )}
                </div>
                <span className="text-sm text-[#4B3D57] tabular-nums">{formatDate(cmt.createdAt)}</span>
              </div>
              <p className="text-[#493d54] leading-relaxed text-sm pl-6 whitespace-pre-wrap break-words">
                {cmt.content}
              </p>
            </div>
          ))
        )}
      </div>

      {/* Add Comment Form */}
      <form onSubmit={handleSubmit} className="pt-2 border-t border-[#efe9f4] space-y-2.5">
        {successMsg && (
          <div className="bg-[#f1f6f3] border border-[#cde0d4] text-[#26543b] text-sm font-medium p-2.5 rounded-xl flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Sua mensagem foi enviada. Obrigada pelo carinho e apoio.</span>
          </div>
        )}

        <div>
          <textarea
            value={commentText}
            onChange={(e) => setCommentText(e.target.value)}
            placeholder="Escreva uma palavra de acolhimento ou cuidado sobre este local..."
            rows={2}
            maxLength={600}
            className="w-full bg-white border border-[#e6dfee] rounded-xl p-2.5 text-sm sm:text-sm text-[#261d2e] placeholder:text-[#8c7e99]"
            required
          />
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <label className="flex items-center gap-1.5 text-sm text-[#493d54] cursor-pointer select-none min-h-[44px]">
              <input
                type="checkbox"
                checked={isAnonymous}
                onChange={(e) => setIsAnonymous(e.target.checked)}
                className="w-4 h-4 accent-[#5B3A7E] rounded border-[#ddd1ea]"
              />
              <span className="font-medium">Enviar sem me identificar</span>
            </label>

            {!isAnonymous && (
              <input
                type="text"
                value={authorName}
                onChange={(e) => setAuthorName(e.target.value)}
                placeholder="Apelido"
                aria-label="Seu nome ou apelido"
                className="bg-white border border-[#ddd1ea] rounded-lg px-2.5 py-1.5 text-sm text-[#261d2e] w-36 min-h-[38px]"
              />
            )}
          </div>

          <button
            type="submit"
            disabled={isSubmitting || !commentText.trim()}
            className="min-h-[44px] px-4 py-2 bg-[#5B3A7E] hover:bg-[#492D66] disabled:bg-[#cfc5da] text-white font-semibold rounded-xl text-sm flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:cursor-not-allowed shrink-0"
          >
            <Send className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Enviar apoio</span>
          </button>
        </div>

        {cooldownMsg && (
          <p role="alert" className="text-sm text-[#7f3347] font-medium">
            {cooldownMsg}
          </p>
        )}

        {/* Honest visibility guidance */}
        <div className="flex items-start gap-2 text-sm text-[#4B3D57] pt-2 border-t border-[#efe9f4]">
          <Globe className="w-4 h-4 text-[#5B3A7E] shrink-0 mt-0.5" aria-hidden="true" />
          <span>
            Comentários são apenas para maiores de 18 anos. As mensagens ficam visíveis para quem abre este ponto no mapa. Para sua proteção, não coloque nome completo, endereço ou telefone.
          </span>
        </div>
      </form>
    </div>
  );
};
