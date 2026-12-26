import React, { useEffect, useRef } from 'react';
import { ArrowLeft, EyeOff, FileText, ShieldCheck } from 'lucide-react';

export type LegalDocumentType = 'privacy' | 'terms';

interface LegalModalProps {
  docType: LegalDocumentType | null;
  onClose: () => void;
  onSwitchDoc: (doc: LegalDocumentType) => void;
  onQuickExit: () => void;
}

export const LegalModal: React.FC<LegalModalProps> = ({
  docType,
  onClose,
  onSwitchDoc,
  onQuickExit
}) => {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!docType) return;
    const timer = setTimeout(() => {
      containerRef.current?.focus();
    }, 50);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [docType, onClose]);

  if (!docType) return null;

  const isPrivacy = docType === 'privacy';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="legal-modal-title"
      className="fixed inset-0 z-[70] flex items-center justify-center p-2.5 sm:p-4 bg-[#261d2e]/55 backdrop-blur-sm overflow-y-auto"
    >
      <div
        ref={containerRef}
        tabIndex={-1}
        className="bg-white border-2 border-[#e6dfee] rounded-2xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden shadow-2xl outline-none"
      >
        {/* Top bar with Back and Quick Exit always visible */}
        <header className="px-4 sm:px-6 py-3.5 bg-[#faf8fb] border-b border-[#e6dfee] flex flex-wrap items-center justify-between gap-2 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-3.5 py-2 rounded-xl bg-white hover:bg-[#f3eef8] border-2 border-[#ddd1ea] text-[#261d2e] text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4 text-[#5B3A7E] shrink-0" aria-hidden="true" />
            <span>Voltar</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onClose();
              onQuickExit();
            }}
            title="Disfarçar esta tela imediatamente"
            aria-label="Sair rápido e disfarçar tela"
            className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[#FDEEF2] hover:bg-[#f9dce4] border-2 border-[#9B2C4A] text-[#7A1F38] text-sm font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <EyeOff className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Sair rápido</span>
          </button>
        </header>

        {/* Document Header */}
        <div className="px-5 sm:px-8 pt-5 pb-4 border-b border-[#efe9f4] bg-white shrink-0">
          <div className="flex items-center gap-2.5 text-[#5B3A7E] text-sm font-semibold mb-1">
            {isPrivacy ? (
              <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
            ) : (
              <FileText className="w-4 h-4 shrink-0" aria-hidden="true" />
            )}
            <span>Última atualização: 13/12/2026</span>
          </div>
          <h1
            id="legal-modal-title"
            className="text-2xl sm:text-3xl font-bold text-[#261d2e] font-heading"
          >
            {isPrivacy ? 'Política de Privacidade' : 'Termos de Uso'}
          </h1>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-5 sm:px-8 py-6 space-y-6 text-base text-[#3E314A] leading-relaxed">
          {isPrivacy ? (
            <>
              <section className="space-y-2">
                <h2 className="text-lg font-bold text-[#261d2e] font-heading">
                  Quem cuida dos seus dados
                </h2>
                <p>
                  O AssédioAki é um projeto acadêmico. Os responsáveis são Graziele da Silva e
                  Josué Monteiro de Sousa. Contato para qualquer pedido sobre seus dados:{' '}
                  <a
                    href="mailto:admin@assedioaki.com.br"
                    className="font-semibold text-[#5B3A7E] underline hover:text-[#492D66]"
                  >
                    admin@assedioaki.com.br
                  </a>
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="text-lg font-bold text-[#261d2e] font-heading">
                  O que o site não faz
                </h2>
                <p>
                  O AssédioAki não é um canal oficial de denúncia e não envia seu relato à polícia
                  nem a outros órgãos. Em perigo, ligue <strong>190</strong>. Para denunciar, use o{' '}
                  <strong>180</strong>, o <strong>181</strong> ou a Delegacia Virtual de SC.
                </p>
              </section>

              <section className="space-y-3">
                <h2 className="text-lg font-bold text-[#261d2e] font-heading">
                  Que dados tratamos e para quê
                </h2>
                <div className="overflow-x-auto border border-[#e6dfee] rounded-xl">
                  <table className="w-full text-left border-collapse text-sm sm:text-base">
                    <thead>
                      <tr className="bg-[#f3eef8] text-[#261d2e]">
                        <th scope="col" className="p-3 font-bold border-b border-[#e6dfee]">
                          Situação
                        </th>
                        <th scope="col" className="p-3 font-bold border-b border-[#e6dfee]">
                          Dados
                        </th>
                        <th scope="col" className="p-3 font-bold border-b border-[#e6dfee]">
                          Para quê
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#efe9f4] bg-white">
                      <tr>
                        <th scope="row" className="p-3 font-semibold text-[#261d2e] align-top">
                          Relato
                        </th>
                        <td className="p-3 align-top">
                          Título, descrição, tipo, data, cidade, local digitado, ponto no mapa
                          (aproximado, exato ou nenhum, como você escolher), informações sobre quem
                          fez e testemunhas, nome de arquivo anexado
                        </td>
                        <td className="p-3 align-top">
                          Publicar o mapa e permitir que outras pessoas entendam o que está
                          acontecendo
                        </td>
                      </tr>
                      <tr>
                        <th scope="row" className="p-3 font-semibold text-[#261d2e] align-top">
                          PIN
                        </th>
                        <td className="p-3 align-top">
                          Guardado apenas como código embaralhado (hash)
                        </td>
                        <td className="p-3 align-top">
                          Permitir que só você consulte, edite e apague o relato
                        </td>
                      </tr>
                      <tr>
                        <th scope="row" className="p-3 font-semibold text-[#261d2e] align-top">
                          Comentário
                        </th>
                        <td className="p-3 align-top">
                          Apelido, texto, data e fuso horário
                        </td>
                        <td className="p-3 align-top">
                          Troca de apoio entre visitantes
                        </td>
                      </tr>
                      <tr>
                        <th scope="row" className="p-3 font-semibold text-[#261d2e] align-top">
                          Conta (opcional)
                        </th>
                        <td className="p-3 align-top">
                          Nome, e-mail, foto do Google (se usar), data do aceite
                        </td>
                        <td className="p-3 align-top">
                          Identificar seu acesso
                        </td>
                      </tr>
                      <tr>
                        <th scope="row" className="p-3 font-semibold text-[#261d2e] align-top">
                          Contato e voluntariado
                        </th>
                        <td className="p-3 align-top">
                          Nome, e-mail, mensagem, município e área de interesse
                        </td>
                        <td className="p-3 align-top">
                          Responder você
                        </td>
                      </tr>
                      <tr>
                        <th scope="row" className="p-3 font-semibold text-[#261d2e] align-top">
                          Segurança
                        </th>
                        <td className="p-3 align-top">
                          Registros de ações (data, tipo de aparelho, fuso horário e, se houver
                          login, nome e e-mail) e um código derivado do endereço IP
                        </td>
                        <td className="p-3 align-top">
                          Evitar abuso e excesso de envios
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </section>

              <section className="space-y-2">
                <h2 className="text-lg font-bold text-[#261d2e] font-heading">
                  O que fica público
                </h2>
                <p>
                  O título, a descrição, o tipo, a data, a cidade, o local digitado e o ponto no
                  mapa (se você escolher mostrar) podem ser vistos por qualquer pessoa. Os
                  comentários também.{' '}
                  <strong className="text-[#261d2e]">
                    Não escreva nomes, telefones, endereços ou detalhes que identifiquem você ou
                    outra pessoa.
                  </strong>
                </p>
                <p>
                  As informações sobre quem fez e sobre testemunhas não são publicadas. Elas são
                  codificadas no seu navegador com o seu PIN antes do envio; se você esquecer o
                  PIN, não conseguimos recuperá-las para você.
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="text-lg font-bold text-[#261d2e] font-heading">
                  Dados sensíveis e base legal
                </h2>
                <p>
                  Um relato pode revelar informações sobre sua vida sexual, saúde ou outros dados
                  sensíveis. Só tratamos esses dados com o seu consentimento específico (LGPD,
                  art. 11, I), dado antes do envio. Registros de segurança são tratados com base no
                  legítimo interesse de proteger o site e quem o usa. Contato e conta são tratados
                  para atender ao seu pedido.
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="text-lg font-bold text-[#261d2e] font-heading">
                  Com quem os dados passam
                </h2>
                <p>Não vendemos dados e não usamos publicidade. O funcionamento depende de:</p>
                <ul className="list-disc pl-5 space-y-1">
                  <li>
                    <strong className="text-[#261d2e]">Supabase:</strong> banco de dados e login;
                  </li>
                  <li>
                    <strong className="text-[#261d2e]">Hostinger:</strong> hospedagem do site e
                    envio de e-mails;
                  </li>
                  <li>
                    <strong className="text-[#261d2e]">Google:</strong> login opcional e fontes de
                    texto;
                  </li>
                  <li>
                    <strong className="text-[#261d2e]">OpenStreetMap:</strong> imagens do mapa;
                  </li>
                  <li>
                    <strong className="text-[#261d2e]">unpkg:</strong> arquivo de estilo do mapa;
                  </li>
                  <li>
                    <strong className="text-[#261d2e]">GitHub Pages:</strong> se você acessar o
                    endereço de testes.
                  </li>
                </ul>
                <p>
                  Alguns desses serviços podem tratar dados, como o endereço IP, fora do Brasil.
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="text-lg font-bold text-[#261d2e] font-heading">
                  O que fica salvo no seu aparelho
                </h2>
                <p>
                  Não usamos cookies de publicidade nem de análise de acesso. Usamos o
                  armazenamento do navegador para: rascunho automático do relato (apenas na aba
                  atual, em sessionStorage; só vai para o armazenamento permanente por até 24 horas
                  se você confirmar em &ldquo;Salvar rascunho&rdquo;), códigos dos seus relatos
                  (apenas na aba atual, apagados ao fechar o navegador), cópia dos relatos públicos,
                  sessão de login, registros de ações, tamanho do texto e o aceite da janela de
                  boas-vindas. Você também pode usar o botão &ldquo;Apagar dados deste aparelho&rdquo;
                  em Mais → Meus relatos. Em aparelho compartilhado, use uma aba anônima ou limpe
                  os dados do navegador. O botão &ldquo;Sair rápido&rdquo; não apaga o histórico nem
                  esses dados.
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="text-lg font-bold text-[#261d2e] font-heading">
                  Por quanto tempo guardamos
                </h2>
                <ul className="list-disc pl-5 space-y-1">
                  <li>
                    Relatos e comentários: até serem apagados por você ou pela moderação, ou até o
                    fim do projeto.
                  </li>
                  <li>Código derivado do IP: cerca de 24 horas, apagado na limpeza seguinte.</li>
                  <li>Mensagens de contato e voluntariado: até 12 meses.</li>
                  <li>Registros de segurança: até 6 meses.</li>
                  <li>Conta: até você pedir a exclusão.</li>
                </ul>
              </section>

              <section className="space-y-2">
                <h2 className="text-lg font-bold text-[#261d2e] font-heading">Seus direitos</h2>
                <p>
                  Você pode pedir confirmação de que tratamos seus dados, acesso, correção,
                  anonimização, bloqueio, exclusão, portabilidade, informação sobre compartilhamento
                  e revogação do consentimento (LGPD, art. 18). Relatos podem ser apagados por você
                  no site, com o código e o PIN. Para o restante, escreva para{' '}
                  <a
                    href="mailto:admin@assedioaki.com.br"
                    className="font-semibold text-[#5B3A7E] underline hover:text-[#492D66]"
                  >
                    admin@assedioaki.com.br
                  </a>
                  . Respondemos em até 15 dias. Se não ficar satisfeita, você pode procurar a ANPD
                  (Autoridade Nacional de Proteção de Dados).
                </p>
                <p>
                  Sem o PIN, não conseguimos confirmar que um relato anônimo é seu. Podemos pedir
                  outras informações antes de agir.
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="text-lg font-bold text-[#261d2e] font-heading">Idade</h2>
                <p>
                  Qualquer pessoa pode consultar as informações. Publicar relatos, comentar e criar
                  conta é para maiores de 18 anos. Se você tem menos, fale com uma pessoa adulta de
                  confiança, ligue 100 ou procure o Conselho Tutelar.
                </p>
              </section>
            </>
          ) : (
            <ol className="list-decimal pl-5 space-y-4">
              <li>
                <strong className="text-[#261d2e]">O que é.</strong> Projeto acadêmico de
                acolhimento e orientação sobre violência de gênero em Santa Catarina. Não é serviço
                de emergência, não substitui boletim de ocorrência, advogada ou atendimento
                psicológico e não envia relatos a autoridades.
              </li>
              <li>
                <strong className="text-[#261d2e]">Quem pode usar.</strong> Qualquer pessoa pode
                consultar as informações. Publicar relatos, comentar e criar conta é para maiores
                de 18 anos.
              </li>
              <li>
                <strong className="text-[#261d2e]">Seu relato.</strong> Conte o que você viveu ou
                presenciou, com boa-fé. O que for público pode ser visto, copiado ou fotografado por
                outras pessoas.
              </li>
              <li>
                <strong className="text-[#261d2e]">Não é permitido:</strong> publicar nomes,
                telefones, documentos, endereços, perfis ou imagens que identifiquem alguém; acusar
                pessoas identificáveis; publicar informação falsa; ofender, ameaçar ou discriminar;
                fazer propaganda ou incluir links; tentar acessar o relato de outra pessoa.
              </li>
              <li>
                <strong className="text-[#261d2e]">Moderação.</strong> Podemos ocultar ou apagar
                conteúdo que descumpra estes termos. Para pedir a retirada de um conteúdo, escreva
                para{' '}
                <a
                  href="mailto:admin@assedioaki.com.br"
                  className="font-semibold text-[#5B3A7E] underline hover:text-[#492D66]"
                >
                  admin@assedioaki.com.br
                </a>
                .
              </li>
              <li>
                <strong className="text-[#261d2e]">Seu PIN.</strong> Guarde o código e o PIN. Não
                conseguimos recuperá-los.
              </li>
              <li>
                <strong className="text-[#261d2e]">Limites.</strong> O site pode ficar fora do ar,
                mudar ou ser encerrado. Os relatos não são investigados nem verificados por nós.
              </li>
              <li>
                <strong className="text-[#261d2e]">Mudanças.</strong> A data no topo indica a
                versão atual.
              </li>
            </ol>
          )}
        </div>

        {/* Footer switch between Privacy Policy and Terms */}
        <footer className="px-5 sm:px-8 py-3.5 bg-[#faf8fb] border-t border-[#e6dfee] flex flex-wrap items-center justify-between gap-3 shrink-0">
          <button
            type="button"
            onClick={() => onSwitchDoc(isPrivacy ? 'terms' : 'privacy')}
            className="min-h-[44px] px-3 py-2 rounded-xl text-sm font-semibold text-[#5B3A7E] hover:bg-[#f3eef8] underline cursor-pointer"
          >
            {isPrivacy ? 'Ler Termos de Uso' : 'Ler Política de Privacidade'}
          </button>

          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-5 py-2 rounded-xl bg-[#5B3A7E] hover:bg-[#492D66] text-white text-sm font-semibold cursor-pointer"
          >
            Voltar
          </button>
        </footer>
      </div>
    </div>
  );
};
