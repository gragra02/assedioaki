import React, { useState, useEffect } from 'react';
import { Navbar, NavSection } from './components/Navbar';
import { QuickExitMask } from './components/QuickExitMask';
import { AuthModal } from './components/AuthModal';
import { HeatmapView } from './components/HeatmapView';
import { ReportFormModal } from './components/ReportFormModal';
import { CaseTracker } from './components/CaseTracker';
import { MenuModal, MenuModalSection } from './components/MenuModal';
import { AdminPanelModal } from './components/AdminPanelModal';
import { SupportNetwork } from './components/SupportNetwork';
import { SupportInstitutions } from './components/SupportInstitutions';
import { FloatingHelpButton } from './components/FloatingHelpButton';
import { AccessibilityButton } from './components/AccessibilityButton';
import { SafeSpaceDeclarationModal } from './components/SafeSpaceDeclarationModal';
import { LegalModal, LegalDocumentType } from './components/LegalModal';
import { SUPPORT_CENTERS } from './lib/initialData';
import { filterOutExampleReports, isRemovedExampleReportId } from './lib/geo';
import { clearReportDraft, purgeExpiredOrLegacyPersistentDraft } from './lib/draftStorage';
import {
  Report,
  User,
  ReportComment,
  TimelineEvent
} from './types';
import {
  supabase,
  mapDbRowToReport,
  mapReportToDbRow,
  mapAdminReportUpdateToDbRow
} from './lib/supabase';
import { getServerRefusal } from './lib/serverMessage';
import { parsePinMutationStatus } from './lib/pinRpc';
import { addAccessLog } from './lib/accessLogs';
import { saveRegisteredUser, isUserBlocked, isOfficialAdminEmail } from './lib/adminAuth';
import dianaAvatar from './assets/diana-avatar.webp';

const VALID_SECTIONS: NavSection[] = [
  'report',
  'heatmap',
  'locator',
  'authorities',
  'support',
  'track'
];

const PUBLIC_REPORT_COLUMNS =
  'id, title, description, category, location_type, address, city, state, lat, lng, date_time, period_of_day, risk_level, status, created_at';

function sanitizeReportForLocalCache(report: Report): Report {
  return {
    id: report.id,
    accessKey: '',
    isAnonymous: report.isAnonymous ?? true,
    title: report.title,
    category: report.category,
    locationType: report.locationType,
    address: report.address,
    city: report.city,
    state: report.state,
    lat: report.hideLocation ? 0 : report.lat,
    lng: report.hideLocation ? 0 : report.lng,
    dateTime: report.dateTime,
    periodOfDay: report.periodOfDay,
    description: report.description,
    riskLevel: report.riskLevel,
    status: report.status,
    createdAt: report.createdAt,
    updatedAt: report.updatedAt,
    timeline: [],
    attachments: [],
    hideLocation: report.hideLocation,
    comments: report.comments
  };
}

interface AppProps {
  isCalculatorMode?: boolean;
  onCalculatorQuickExit?: () => void;
}

export default function App({
  isCalculatorMode = false,
  onCalculatorQuickExit
}: AppProps = {}) {
  const [activeSection, setActiveSection] = useState<NavSection>(() => {
    const params = new URLSearchParams(window.location.search);
    const viewParam = params.get('view') as NavSection | null;
    if (viewParam && VALID_SECTIONS.includes(viewParam)) {
      return viewParam;
    }
    return 'heatmap';
  });

  const [isMasked, setIsMasked] = useState<boolean>(false);
  const [isAuthOpen, setIsAuthOpen] = useState<boolean>(false);
  const [authReturnToReport, setAuthReturnToReport] = useState<boolean>(false);
  const [isAdminPanelOpen, setIsAdminPanelOpen] = useState<boolean>(false);
  const [legalDoc, setLegalDoc] = useState<LegalDocumentType | null>(null);

  useEffect(() => {
    purgeExpiredOrLegacyPersistentDraft();
    try {
      localStorage.removeItem('assedioaki_my_report_ids');
    } catch {
      // Ignore storage errors
    }
  }, []);
  const [isMenuModalOpen, setIsMenuModalOpen] = useState<boolean>(false);
  const [isSafeSpaceOpen, setIsSafeSpaceOpen] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem('assedioaki_safespace_accepted') !== 'true';
    } catch {
      return true;
    }
  });
  const [menuModalSection, setMenuModalSection] = useState<MenuModalSection | undefined>('privacy');
  const [user, setUser] = useState<User | null>(null);

  const [reports, setReports] = useState<Report[]>(() => {
    const saved = localStorage.getItem('assedioaki_reports');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          return filterOutExampleReports(parsed)
            .filter((r: any) => !r.state || r.state === 'SC')
            .map((r: any) => sanitizeReportForLocalCache(r as Report));
        }
      } catch {
        return [];
      }
    }
    return [];
  });

  const [selectedTrackId, setSelectedTrackId] = useState<string>('');
  const [myReportIds, setMyReportIds] = useState<string[]>(() => {
    try {
      localStorage.removeItem('assedioaki_my_report_ids');
      const saved = sessionStorage.getItem('assedioaki_my_report_ids');
      if (saved) {
        const parsed = JSON.parse(saved);
        return Array.isArray(parsed)
          ? parsed.filter((id) => typeof id === 'string' && !isRemovedExampleReportId(id))
          : [];
      }
    } catch {
      // Ignore parse errors
    }
    return [];
  });
  const [focusedReportRequest, setFocusedReportRequest] = useState<{
    reportId: string;
    nonce: number;
  } | null>(null);
  const [reportLocationPreload, setReportLocationPreload] = useState<{
    lat?: number;
    lng?: number;
    address?: string;
  }>({});
  const [editingReport, setEditingReport] = useState<Report | null>(null);
  const [editingPin, setEditingPin] = useState<string>('');

  // Optional Supabase OAuth session listener (e.g. Google/Gmail redirect)
  useEffect(() => {
    if (!supabase) return;

    const applySupabaseSessionUser = async (sessionUser: any) => {
      if (!sessionUser?.email) return;
      if (isUserBlocked(sessionUser.email)) {
        await supabase.auth.signOut();
        return;
      }
      const isAdmin = isOfficialAdminEmail(sessionUser.email);
      const isGoogleProvider = sessionUser.app_metadata?.provider === 'google';
      const mappedUser: User = {
        id: sessionUser.id,
        name:
          sessionUser.user_metadata?.full_name ||
          sessionUser.user_metadata?.name ||
          (isAdmin ? 'Administrador Geral SC' : sessionUser.email.split('@')[0] || 'Usuária'),
        email: sessionUser.email,
        avatar: sessionUser.user_metadata?.avatar_url || undefined,
        isAnonymous: false,
        role: isAdmin ? 'admin' : 'user',
        declarationAcceptedAt: new Date().toISOString(),
        authProvider: isGoogleProvider ? 'google' : 'email'
      };
      setUser(mappedUser);
      await saveRegisteredUser(mappedUser);
    };

    supabase.auth.getSession().then(({ data }) => {
      if (data?.session?.user) {
        applySupabaseSessionUser(data.session.user);
      }
    });

    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_IN' && session?.user) {
        applySupabaseSessionUser(session.user);
        const role = isOfficialAdminEmail(session.user.email) ? 'admin' : 'user';
        if (session.user.app_metadata?.provider === 'google') {
          addAccessLog(
            role === 'admin'
              ? 'Login Administrativo com Google Realizado'
              : 'Autenticação com Gmail / Google Realizada',
            session.user.user_metadata?.full_name || session.user.email || 'Usuária Google',
            session.user.email,
            role
          );
        }
      } else if (event === 'SIGNED_OUT') {
        setUser(null);
      }
    });

    return () => {
      listener.subscription.unsubscribe();
    };
  }, []);

  const isAdminSessionCandidate = Boolean(
    user && !user.isAnonymous && user.role === 'admin' && isOfficialAdminEmail(user.email)
  );

  // Sync with Supabase (admin uses 'reports', everyone else uses 'reports_public')
  useEffect(() => {
    let cancelled = false;

    async function fetchFromSupabase() {
      if (!supabase) return;

      try {
        let canReadFullReportsTable = false;
        if (isAdminSessionCandidate) {
          const { data: sessionData } = await supabase.auth.getSession();
          const sessionEmail = sessionData?.session?.user?.email;
          canReadFullReportsTable = Boolean(
            sessionEmail && isOfficialAdminEmail(sessionEmail)
          );
        }

        const reportsQuery = canReadFullReportsTable
          ? supabase
              .from('reports')
              .select('*')
              .order('created_at', { ascending: false })
          : supabase
              .from('reports_public')
              .select(PUBLIC_REPORT_COLUMNS)
              .order('created_at', { ascending: false });

        const { data: reportsData, error: reportsError } = await reportsQuery;

        if (reportsError) {
          console.error('Erro ao carregar relatos do Supabase:', reportsError.message);
        }

        const { data: commentsData, error: commentsError } = await supabase
          .from('report_comments')
          .select('*')
          .order('created_at', { ascending: false });

        if (commentsError) {
          console.error('Erro ao carregar comentários do Supabase:', commentsError.message);
        }

        if (!cancelled && !reportsError && reportsData) {
          let currentMyIds = new Set<string>();
          try {
            const savedIds = localStorage.getItem('assedioaki_my_report_ids');
            if (savedIds) {
              const parsedIds = JSON.parse(savedIds);
              if (Array.isArray(parsedIds)) {
                parsedIds.forEach((id: string) => currentMyIds.add(id));
              }
            }
          } catch {
            // ignore
          }

          const mappedReports = reportsData.map((row) => {
            const rowComments: ReportComment[] = (commentsData || [])
              .filter((c) => c.report_id === row.id)
              .map((c) => ({
                id: c.id,
                reportId: c.report_id,
                authorName: c.author_name,
                isAnonymous: c.is_anonymous,
                content: c.content,
                createdAt: c.created_at,
                ip: c.ip,
                timeZone: c.time_zone
              }));
            const baseMapped = mapDbRowToReport(row, rowComments);
            if (currentMyIds.has(row.id)) {
              return {
                ...baseMapped,
                registeredByCurrentUser: true
              };
            }
            return baseMapped;
          });
          setReports(mappedReports);
        }
      } catch (err) {
        console.error('Erro na sincronização inicial com Supabase:', err);
      }
    }

    fetchFromSupabase();
    return () => {
      cancelled = true;
    };
  }, [isAdminSessionCandidate]);

  useEffect(() => {
    const sanitizedForStorage = reports.map(sanitizeReportForLocalCache);
    localStorage.setItem('assedioaki_reports', JSON.stringify(sanitizedForStorage));
  }, [reports]);

  useEffect(() => {
    try {
      sessionStorage.setItem('assedioaki_my_report_ids', JSON.stringify(myReportIds));
    } catch {
      // Ignore storage errors
    }
  }, [myReportIds]);

  // Lock background scroll while mandatory Safe Space Declaration is open
  useEffect(() => {
    if (isSafeSpaceOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [isSafeSpaceOpen]);

  // ESC shortcut activates Quick Exit Mask in capture phase, respecting map fullscreen and notice modal
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const isEsc = e.key === 'Escape' || e.key === 'Esc' || e.code === 'Escape' || e.keyCode === 27;
      if (!isEsc) return;
      if (
        document.body.dataset.mapFullscreen === 'true' ||
        document.body.dataset.noticeModalOpen === 'true'
      ) {
        return;
      }
      e.preventDefault();
      if (isCalculatorMode && onCalculatorQuickExit) {
        onCalculatorQuickExit();
      } else {
        setIsMasked(true);
      }
    };
    document.addEventListener('keydown', handleKeyDown, { capture: true });
    return () => document.removeEventListener('keydown', handleKeyDown, { capture: true });
  }, [isCalculatorMode, onCalculatorQuickExit]);

  const triggerQuickExit = () => {
    if (isCalculatorMode && onCalculatorQuickExit) {
      onCalculatorQuickExit();
    } else {
      setIsMasked(true);
    }
  };

  const navigateTo = (section: NavSection) => {
    setActiveSection(section);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleAddNewReport = async (newReport: Report): Promise<true | string> => {
    if (supabase) {
      const { error } = await supabase.from('reports').insert(mapReportToDbRow(newReport));
      if (error) {
        console.error('Erro ao inserir relato no Supabase:', error.message);
        return getServerRefusal(
          error.message,
          'Não conseguimos enviar agora. Seus dados não foram perdidos. Tente de novo em instantes.'
        );
      }
    }
    const sanitizedReport: Report = { ...newReport, accessKey: '' };
    setReports((prev) => [sanitizedReport, ...prev]);
    setMyReportIds((prev) => (prev.includes(newReport.id) ? prev : [newReport.id, ...prev]));
    return true;
  };

  const handleUpdateReport = async (
    updatedReport: Report,
    pin?: string
  ): Promise<boolean> => {
    const isAdminUser = Boolean(
      user && !user.isAnonymous && isOfficialAdminEmail(user.email)
    );

    if (supabase) {
      if (isAdminUser) {
        const { error } = await supabase
          .from('reports')
          .update(mapAdminReportUpdateToDbRow(updatedReport))
          .eq('id', updatedReport.id);
        if (error) {
          console.error('Erro ao atualizar relato (admin) no Supabase:', error.message);
          return false;
        }
      } else {
        if (!pin || !pin.trim()) {
          return false;
        }
        const { data, error } = await supabase.rpc('update_report_with_pin', {
          p_id: updatedReport.id,
          p_pin: pin.trim(),
          p_data: mapReportToDbRow(updatedReport)
        });
        if (error) {
          console.error('Erro ao atualizar relato com PIN no Supabase:', error.message);
        }
        if (parsePinMutationStatus(data, error) !== 'ok') {
          return false;
        }
      }
    }

    const sanitizedUpdated: Report = { ...updatedReport, accessKey: '' };
    setReports((prev) => {
      const updated = prev.map((r) => (r.id === sanitizedUpdated.id ? sanitizedUpdated : r));
      localStorage.setItem(
        'assedioaki_reports',
        JSON.stringify(updated.map(sanitizeReportForLocalCache))
      );
      return updated;
    });
    setMyReportIds((prev) =>
      prev.includes(updatedReport.id) ? prev : [updatedReport.id, ...prev]
    );
    setEditingPin('');
    return true;
  };

  const handleAddComment = async (
    reportId: string,
    newComment: ReportComment
  ): Promise<true | string> => {
    if (supabase) {
      const { error } = await supabase.from('report_comments').insert({
        id: newComment.id,
        report_id: reportId,
        author_name: newComment.authorName,
        is_anonymous: newComment.isAnonymous ?? true,
        content: newComment.content,
        ip: newComment.ip || null,
        time_zone: newComment.timeZone || null,
        created_at: newComment.createdAt
      });
      if (error) {
        console.error('Erro ao inserir comentário no Supabase:', error.message);
        return getServerRefusal(
          error.message,
          'Não conseguimos enviar agora. Seu texto continua aqui. Tente de novo em instantes.'
        );
      }
    }

    setReports((prev) =>
      prev.map((rep) =>
        rep.id === reportId
          ? { ...rep, comments: [newComment, ...(rep.comments || [])] }
          : rep
      )
    );
    return true;
  };

  const handleDeleteReport = async (
    reportId: string,
    pin?: string
  ): Promise<boolean> => {
    const isAdminUser = Boolean(
      user && !user.isAnonymous && isOfficialAdminEmail(user.email)
    );

    if (supabase) {
      if (isAdminUser) {
        const { error } = await supabase.from('reports').delete().eq('id', reportId);
        if (error) {
          console.error('Erro ao excluir relato (admin) no Supabase:', error.message);
          return false;
        }
      } else {
        if (!pin || !pin.trim()) {
          return false;
        }
        const { data, error } = await supabase.rpc('delete_report_with_pin', {
          p_id: reportId,
          p_pin: pin.trim()
        });
        if (error) {
          console.error('Erro ao excluir relato com PIN no Supabase:', error.message);
        }
        if (parsePinMutationStatus(data, error) !== 'ok') {
          return false;
        }
      }
    }

    setReports((prev) => {
      const updated = prev.filter((r) => r.id !== reportId);
      localStorage.setItem(
        'assedioaki_reports',
        JSON.stringify(updated.map(sanitizeReportForLocalCache))
      );
      return updated;
    });
    setMyReportIds((prev) => prev.filter((id) => id !== reportId));
    return true;
  };

  const handleDeleteComment = async (reportId: string, commentId: string) => {
    setReports((prev) => {
      const updated = prev.map((rep) => {
        if (rep.id === reportId && rep.comments) {
          return {
            ...rep,
            comments: rep.comments.filter((c) => c.id !== commentId)
          };
        }
        return rep;
      });
      localStorage.setItem(
        'assedioaki_reports',
        JSON.stringify(updated.map(sanitizeReportForLocalCache))
      );
      return updated;
    });
    if (supabase && user && !user.isAnonymous && isOfficialAdminEmail(user.email)) {
      const { error } = await supabase.from('report_comments').delete().eq('id', commentId);
      if (error) {
        console.error('Erro ao excluir comentário no Supabase:', error.message);
      }
    }
  };

  const handleSelectReportForTrack = (reportId: string) => {
    setSelectedTrackId(reportId);
    navigateTo('track');
  };

  const handleNewReportAtLocation = (lat: number, lng: number, address: string) => {
    setEditingReport(null);
    setEditingPin('');
    setReportLocationPreload({ lat, lng, address });
    navigateTo('report');
  };

  const handleAddTimelineNote = async (
    reportId: string,
    note: string,
    pin?: string,
    currentTimeline?: TimelineEvent[]
  ): Promise<boolean> => {
    const newEvent: TimelineEvent = {
      id: 'tl-' + Date.now(),
      date: new Date().toISOString(),
      title: 'Atualização registrada por você',
      note,
      actor: 'Usuária'
    };

    const existingReport = reports.find((r) => r.id === reportId);
    const baseTimeline = currentTimeline ?? existingReport?.timeline ?? [];
    const updatedTimeline = [...baseTimeline, newEvent];

    const isAdminUser = Boolean(
      user && !user.isAnonymous && isOfficialAdminEmail(user.email)
    );

    if (supabase) {
      if (isAdminUser) {
        const { error } = await supabase
          .from('reports')
          .update({ timeline: updatedTimeline, updated_at: new Date().toISOString() })
          .eq('id', reportId);
        if (error) {
          console.error('Erro ao atualizar timeline (admin) no Supabase:', error.message);
          return false;
        }
      } else {
        if (!pin || !pin.trim()) {
          return false;
        }
        const { data, error } = await supabase.rpc('update_timeline_with_pin', {
          p_id: reportId,
          p_pin: pin.trim(),
          p_timeline: updatedTimeline
        });
        if (error) {
          console.error('Erro ao atualizar timeline com PIN no Supabase:', error.message);
        }
        if (parsePinMutationStatus(data, error) !== 'ok') {
          return false;
        }
      }
    }

    setReports((prev) =>
      prev.map((r) =>
        r.id === reportId
          ? {
              ...r,
              timeline: updatedTimeline
            }
          : r
      )
    );
    return true;
  };

  const handleRedirectExternal = () => {
    window.location.replace('https://www.google.com');
  };

  const handleClearDeviceData = () => {
    setMyReportIds([]);
    setReports((prev) =>
      prev.map((r) => (r.registeredByCurrentUser ? { ...r, registeredByCurrentUser: false } : r))
    );
    clearReportDraft();
    try {
      sessionStorage.removeItem('assedioaki_my_report_ids');
      localStorage.removeItem('assedioaki_my_report_ids');
      localStorage.removeItem('assedioaki_reports');
      localStorage.removeItem('assedioaki_access_logs');
      localStorage.removeItem('assedioaki_db_users');
      localStorage.removeItem('assedioaki_last_report_submit_at');
      localStorage.removeItem('assedioaki_last_comment_submit_at');
    } catch {
      // Ignore storage errors
    }
  };

  const openInfoModal = (section?: MenuModalSection) => {
    setMenuModalSection(section);
    setIsMenuModalOpen(true);
  };

  return (
    <div className="min-h-screen bg-[#faf8fb] text-[#261d2e] font-sans flex flex-col justify-between">
      {/* Quick Exit Mask Overlay */}
      {!isCalculatorMode && (
        <QuickExitMask
          isMasked={isMasked}
          onUnmask={() => setIsMasked(false)}
          onRedirectExternal={handleRedirectExternal}
        />
      )}

      {/* Legal Screens (Privacy Policy & Terms of Use) — accessible without login and without losing form state */}
      <LegalModal
        docType={legalDoc}
        onClose={() => setLegalDoc(null)}
        onSwitchDoc={(doc) => setLegalDoc(doc)}
        onQuickExit={triggerQuickExit}
      />

      {/* Mandatory Safe Space Declaration Modal on first session visit */}
      <SafeSpaceDeclarationModal
        isOpen={isSafeSpaceOpen}
        onAccept={() => {
          try {
            sessionStorage.setItem('assedioaki_safespace_accepted', 'true');
          } catch {
            // ignore storage restrictions
          }
          setIsSafeSpaceOpen(false);
        }}
        onQuickExit={triggerQuickExit}
        onOpenLegalDoc={setLegalDoc}
      />

      {/* Optional Auth Modal */}
      <AuthModal
        isOpen={isAuthOpen}
        requireIdentified={authReturnToReport}
        isCalculatorMode={isCalculatorMode}
        onClose={() => {
          setIsAuthOpen(false);
          setAuthReturnToReport(false);
        }}
        onLoginSuccess={(loggedUser) => {
          setUser(loggedUser);
          if (loggedUser.role === 'admin') {
            setIsAdminPanelOpen(true);
          }
          if (authReturnToReport) {
            setAuthReturnToReport(false);
            navigateTo('report');
          }
        }}
        onOpenLegalDoc={setLegalDoc}
      />

      {/* Information & Privacy Modal */}
      <MenuModal
        isOpen={isMenuModalOpen}
        initialSection={menuModalSection}
        reports={reports}
        myReportIds={myReportIds}
        currentUser={user}
        onClose={() => setIsMenuModalOpen(false)}
        onOpenReport={() => {
          setEditingReport(null);
          setEditingPin('');
          setIsMenuModalOpen(false);
          navigateTo('report');
        }}
        onSelectReport={(reportId) => {
          setIsMenuModalOpen(false);
          navigateTo('heatmap');
          setFocusedReportRequest({ reportId, nonce: Date.now() });
        }}
        onTrackReport={(reportId) => {
          setIsMenuModalOpen(false);
          handleSelectReportForTrack(reportId);
        }}
        onEditReport={(report, pin) => {
          setEditingReport(report);
          setEditingPin(pin || '');
          setIsMenuModalOpen(false);
          navigateTo('report');
        }}
        onDeleteReport={handleDeleteReport}
        onClearDeviceData={handleClearDeviceData}
        onOpenLegalDoc={setLegalDoc}
        isCalculatorMode={isCalculatorMode}
      />

      {/* Main Navigation */}
      <Navbar
        activeSection={activeSection}
        onSelectSection={(sec) => {
          setEditingReport(null);
          setEditingPin('');
          navigateTo(sec);
        }}
        onQuickExit={triggerQuickExit}
        user={user}
        onOpenAuth={() => {
          setAuthReturnToReport(false);
          setIsAuthOpen(true);
        }}
        onOpenAdminPanel={() => setIsAdminPanelOpen(true)}
        onLogout={() => {
          setIsAdminPanelOpen(false);
          setUser(null);
          if (supabase) {
            supabase.auth.signOut().catch(() => {});
          }
        }}
        onOpenMenuSection={(sec?: MenuModalSection) => openInfoModal(sec)}
        onOpenLegalDoc={setLegalDoc}
        isCalculatorMode={isCalculatorMode}
      />

      {/* Main Container Content */}
      <main className="max-w-[1440px] mx-auto px-4 sm:px-6 xl:px-8 pt-5 sm:pt-8 pb-10 lg:pb-12 w-full flex-1">
        {activeSection === 'heatmap' && (
          <div className="max-w-[1440px] mx-auto">
            <HeatmapView
              reports={reports}
              supportCenters={SUPPORT_CENTERS}
              mode="heatmap"
              currentUser={user}
              onAddComment={handleAddComment}
              onNewReportAtLocation={handleNewReportAtLocation}
              onOpenNewReport={() => {
                setEditingReport(null);
                setEditingPin('');
                navigateTo('report');
              }}
              onSelectReportForTrack={handleSelectReportForTrack}
              focusedReportRequest={focusedReportRequest}
            />
          </div>
        )}

        {activeSection === 'locator' && (
          <div className="max-w-[1440px] mx-auto">
            <HeatmapView
              reports={reports}
              supportCenters={SUPPORT_CENTERS}
              mode="locator"
              currentUser={user}
              onAddComment={handleAddComment}
              onNewReportAtLocation={handleNewReportAtLocation}
              onSelectReportForTrack={handleSelectReportForTrack}
            />
          </div>
        )}

        {activeSection === 'authorities' && (
          <SupportNetwork supportCenters={SUPPORT_CENTERS} />
        )}

        {activeSection === 'support' && (
          <SupportInstitutions />
        )}

        {activeSection === 'track' && (
          <div className="max-w-4xl mx-auto space-y-4">
            <button
              type="button"
              onClick={() => navigateTo('heatmap')}
              className="min-h-[44px] px-3 py-2 -ml-3 rounded-xl text-sm font-medium text-[#5b3d6e] hover:bg-[#f3eef8] transition-colors cursor-pointer"
            >
              ← Voltar para o Mapa de Calor
            </button>
            <CaseTracker
              reports={reports}
              initialProtocolId={selectedTrackId}
              onAddTimelineNote={handleAddTimelineNote}
            />
          </div>
        )}

        {activeSection === 'report' && (
          <ReportFormModal
            user={user}
            ownReports={reports.filter((r) => myReportIds.includes(r.id) || r.registeredByCurrentUser)}
            initialLat={reportLocationPreload.lat}
            initialLng={reportLocationPreload.lng}
            initialAddress={reportLocationPreload.address}
            editingReport={editingReport}
            editingPin={editingPin}
            onSubmitSuccess={handleAddNewReport}
            onUpdateSuccess={handleUpdateReport}
            onCancel={() => {
              setEditingReport(null);
              setEditingPin('');
              navigateTo('heatmap');
            }}
            onEmergencyExit={() => setIsMasked(true)}
            onGoToTrack={(protocolId) => {
              setEditingReport(null);
              setEditingPin('');
              handleSelectReportForTrack(protocolId);
            }}
            onRequireAuth={() => {
              setAuthReturnToReport(true);
              setIsAuthOpen(true);
            }}
            onOpenMyReports={() => {
              setEditingReport(null);
              setEditingPin('');
              openInfoModal('my_reports');
            }}
            onOpenLegalDoc={setLegalDoc}
            onGoToLocator={() => {
              setEditingReport(null);
              setEditingPin('');
              navigateTo('locator');
            }}
          />
        )}
      </main>

      {/* Calm Institutional & Privacy Footer */}
      <footer className="max-w-[1440px] mx-auto px-4 sm:px-6 xl:px-8 w-full mb-[calc(6rem+env(safe-area-inset-bottom))] lg:mb-16">
        <div className="bg-white border border-[#e6dfee] rounded-2xl p-6 sm:p-7 space-y-4 text-center">
          <div className="flex items-center justify-center gap-2.5">
            <img
              src={dianaAvatar}
              alt="Avatar da Diana"
              className="w-10 h-10 rounded-full object-cover border-2 border-[#5A1E7E]/25 shrink-0"
            />
            <div className="text-left">
              <span className="font-heading font-semibold text-[#261d2e] text-sm block leading-tight">
                Diana · Assédio Aki
              </span>
              <span className="text-sm text-[#5a4e66] block leading-tight">
                Apoio e orientação em Santa Catarina
              </span>
            </div>
          </div>

          <p className="text-sm sm:text-sm text-[#5a4e66] max-w-2xl mx-auto">
            Em perigo imediato, ligue <strong className="text-[#261d2e]">190</strong>. Para apoio gratuito à mulher 24h, ligue <strong className="text-[#261d2e]">180</strong>. Denúncia anônima em SC: <strong className="text-[#261d2e]">181</strong> ou WhatsApp <strong className="text-[#261d2e]">(48) 98844-0083</strong>.
          </p>

          <div className="pt-4 border-t border-[#efe9f4] flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-sm">
            <button
              type="button"
              onClick={() => openInfoModal('identify')}
              className="min-h-[36px] px-2 font-medium text-[#4f3461] hover:text-[#261d2e] cursor-pointer"
            >
              Entender o que vivi
            </button>
            <button
              type="button"
              onClick={() => openInfoModal('my_reports')}
              className="min-h-[36px] px-2 font-medium text-[#4f3461] hover:text-[#261d2e] cursor-pointer"
            >
              Meus relatos
            </button>
            <button
              type="button"
              onClick={() => openInfoModal('suspect_profiles')}
              className="min-h-[36px] px-2 font-medium text-[#4f3461] hover:text-[#261d2e] cursor-pointer"
            >
              Perfis denunciados
            </button>
            <button
              type="button"
              onClick={() => openInfoModal('privacy')}
              className="min-h-[36px] px-2 font-medium text-[#4f3461] hover:text-[#261d2e] cursor-pointer"
            >
              Privacidade e limites
            </button>
            <button
              type="button"
              onClick={() => openInfoModal('about')}
              className="min-h-[36px] px-2 font-medium text-[#4f3461] hover:text-[#261d2e] cursor-pointer"
            >
              Sobre o projeto
            </button>
            <button
              type="button"
              onClick={() => openInfoModal('faqs')}
              className="min-h-[36px] px-2 font-medium text-[#4f3461] hover:text-[#261d2e] cursor-pointer"
            >
              Dúvidas frequentes
            </button>
            <button
              type="button"
              onClick={() => navigateTo('track')}
              className="min-h-[36px] px-2 font-medium text-[#4f3461] hover:text-[#261d2e] cursor-pointer"
            >
              Acompanhar meu relato
            </button>
            <button
              type="button"
              onClick={() => openInfoModal('contact')}
              className="min-h-[36px] px-2 font-medium text-[#4f3461] hover:text-[#261d2e] cursor-pointer"
            >
              Contato
            </button>
            <button
              type="button"
              onClick={() => setLegalDoc('privacy')}
              className="min-h-[36px] px-2 font-medium text-[#4f3461] hover:text-[#261d2e] cursor-pointer"
            >
              Política de Privacidade
            </button>
            <button
              type="button"
              onClick={() => setLegalDoc('terms')}
              className="min-h-[36px] px-2 font-medium text-[#4f3461] hover:text-[#261d2e] cursor-pointer"
            >
              Termos de Uso
            </button>
            {user?.role === 'admin' && (
              <button
                type="button"
                onClick={() => setIsAdminPanelOpen(true)}
                className="min-h-[36px] px-2 font-medium text-[#4B3D57] hover:text-[#4f3461] cursor-pointer"
              >
                Painel administrativo
              </button>
            )}
          </div>
        </div>
      </footer>

      {/* Permanent Bottom-Right Quick Help Floating Button (pointing to 'locator') */}
      <FloatingHelpButton
        onGoToHelp={() => navigateTo('locator')}
        onGoToLocator={() => navigateTo('locator')}
        onQuickExit={triggerQuickExit}
        isHidden={isMasked || isSafeSpaceOpen}
      />

      {/* Discreet Floating Accessibility Button on right edge */}
      <AccessibilityButton isHidden={isMasked} />

      {/* Discreet Admin Management Panel */}
      <AdminPanelModal
        isOpen={isAdminPanelOpen}
        onClose={() => setIsAdminPanelOpen(false)}
        reports={reports}
        onDeleteReport={handleDeleteReport}
        onDeleteComment={handleDeleteComment}
        currentUser={user}
      />
    </div>
  );
}