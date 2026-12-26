import React, { useState, useEffect, useRef } from 'react';
import {
  Report,
  HarassmentType,
  LocationType,
  RiskLevel,
  User,
  ReportDraft,
  SocialPlatformType
} from '../types';
import { encryptData } from '../lib/crypto';
import { validateNewReportPin } from '../lib/pin';
import { saveReportDraft, getReportDraft, clearReportDraft } from '../lib/draftStorage';
import { SC_CITIES_NAMES, getCityCoordinates, findNearestCityByCoords } from '../lib/scCities';
import { applyPrivacyRadiusOffset } from '../lib/geo';
import { findDuplicateOwnReport } from '../lib/duplicateCheck';
import { cleanLocationAddress, getCityCenter } from '../lib/reportLocation';
import { LocationPrivacyModal } from './LocationPrivacyModal';
import { LocationPickerMap } from './LocationPickerMap';
import {
  PostReportNoticeModal,
  shouldOpenPostReportNotice
} from './PostReportNoticeModal';
import { LegalDocumentType } from './LegalModal';
import {
  Shield,
  ShieldCheck,
  Lock,
  MapPin,
  CheckCircle2,
  UserCheck,
  Eye,
  EyeOff,
  Send,
  ArrowRight,
  ArrowLeft,
  Play,
  Trash2,
  PauseCircle,
  X,
  AlertCircle,
  AlertTriangle,
  FileSearch,
  Globe,
  AtSign,
  Check,
  FileText,
  PhoneCall,
  HeartHandshake
} from 'lucide-react';

const SOCIAL_PLATFORM_OPTIONS: Array<{ id: SocialPlatformType; label: string }> = [
  { id: 'whatsapp', label: 'WhatsApp' },
  { id: 'facebook', label: 'Facebook' },
  { id: 'instagram', label: 'Instagram' },
  { id: 'telegram', label: 'Telegram' },
  { id: 'discord', label: 'Discord' },
  { id: 'outros', label: 'Outros' }
];

export type PeriodOfDay = 'manha' | 'tarde' | 'noite' | 'madrugada';

export function formatLocalDateTime(date: Date = new Date()): string {
  const year = String(date.getFullYear());
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${year}-${month}-${day}T${hours}:${minutes}`;
}

export function getPeriodOfDayFromLocalDateTime(dateTimeValue: string): PeriodOfDay {
  const match = dateTimeValue.match(/T(\d{2}):/);
  const hour = match ? parseInt(match[1], 10) : new Date().getHours();
  if (!Number.isFinite(hour)) return 'noite';
  if (hour >= 0 && hour < 6) return 'madrugada';
  if (hour >= 6 && hour < 12) return 'manha';
  if (hour >= 12 && hour < 18) return 'tarde';
  return 'noite';
}

interface ReportFormModalProps {
  user: User | null;
  ownReports?: Report[];
  initialLat?: number;
  initialLng?: number;
  initialAddress?: string;
  editingReport?: Report | null;
  editingPin?: string;
  onSubmitSuccess: (newReport: Report) => Promise<boolean | string> | boolean | void;
  onUpdateSuccess?: (updatedReport: Report, pin: string) => Promise<boolean> | boolean | void;
  onCancel: () => void;
  onEmergencyExit?: () => void;
  onGoToTrack?: (reportId: string) => void;
  onRequireAuth?: () => void;
  onOpenMyReports?: () => void;
  onOpenLegalDoc?: (doc: LegalDocumentType) => void;
  onGoToLocator?: () => void;
}

export const ReportFormModal: React.FC<ReportFormModalProps> = ({
  user,
  ownReports = [],
  initialLat,
  initialLng,
  initialAddress,
  editingReport = null,
  editingPin = '',
  onSubmitSuccess,
  onUpdateSuccess,
  onCancel,
  onEmergencyExit,
  onGoToTrack,
  onRequireAuth,
  onOpenMyReports,
  onOpenLegalDoc,
  onGoToLocator
}) => {
  const isEditMode = Boolean(editingReport);
  const [step, setStep] = useState<number>(1);
  const [isAnonymous, setIsAnonymous] = useState<boolean>(editingReport?.isAnonymous ?? true);
  const [pendingIdentifiedAuth, setPendingIdentifiedAuth] = useState<boolean>(false);
  const [category, setCategory] = useState<HarassmentType>(editingReport?.category ?? 'importunacao_sexual');
  const [isOnlineStalking, setIsOnlineStalking] = useState<boolean>(
    editingReport?.isOnlineStalking ?? (editingReport?.locationType === 'internet')
  );
  const [socialPlatforms, setSocialPlatforms] = useState<SocialPlatformType[]>(
    editingReport?.socialPlatforms?.length
      ? editingReport.socialPlatforms
      : editingReport?.socialPlatform
      ? [editingReport.socialPlatform]
      : []
  );
  const [socialPlatformOther, setSocialPlatformOther] = useState<string>(editingReport?.socialPlatformOther || '');
  const [aggressorProfile, setAggressorProfile] = useState<string>(editingReport?.aggressorProfile || '');
  const [title, setTitle] = useState<string>(editingReport?.title || '');
  const hasInitialPreloadCoords =
    !editingReport &&
    typeof initialLat === 'number' &&
    Number.isFinite(initialLat) &&
    typeof initialLng === 'number' &&
    Number.isFinite(initialLng);

  const initialDetectedCity = editingReport?.city
    ? editingReport.city
    : hasInitialPreloadCoords
    ? findNearestCityByCoords(initialLat!, initialLng!)
    : '';

  const [locationType, setLocationType] = useState<LocationType>(editingReport?.locationType ?? 'transporte_publico');
  const [address, setAddress] = useState<string>(
    editingReport
      ? cleanLocationAddress(editingReport.address, editingReport.city, editingReport.state)
      : cleanLocationAddress(initialAddress)
  );
  const [city, setCity] = useState<string>(initialDetectedCity);
  const [state, setState] = useState<string>(editingReport?.state || 'SC');
  const fallbackCityCoords = getCityCenter(initialDetectedCity);
  const initialFormLat = editingReport
    ? editingReport.hideLocation
      ? fallbackCityCoords[0]
      : editingReport.lat
    : hasInitialPreloadCoords
    ? initialLat!
    : fallbackCityCoords[0];
  const initialFormLng = editingReport
    ? editingReport.hideLocation
      ? fallbackCityCoords[1]
      : editingReport.lng
    : hasInitialPreloadCoords
    ? initialLng!
    : fallbackCityCoords[1];
  // true quando existe um ponto marcado pela pessoa (mapa, "Estou no local agora", coordenadas ou relato salvo).
  const [pointMarked, setPointMarked] = useState<boolean>(
    editingReport ? !editingReport.hideLocation : hasInitialPreloadCoords
  );
  const pendingMapPointRef = useRef<{ lat: number; lng: number } | null>(null);

  const [lat, setLat] = useState<number>(initialFormLat);
  const [lng, setLng] = useState<number>(initialFormLng);
  const [rawLat, setRawLat] = useState<number>(initialFormLat);
  const [rawLng, setRawLng] = useState<number>(initialFormLng);
  const [locationPrivacyMode, setLocationPrivacyMode] = useState<'offset' | 'exact' | 'none' | null>(
    editingReport
      ? editingReport.hideLocation
        ? 'none'
        : editingReport.hasLocationOffset
        ? 'offset'
        : 'exact'
      : null
  );
  const [locationOffsetMeters, setLocationOffsetMeters] = useState<number | undefined>(
    editingReport?.locationOffsetMeters
  );
  const [pendingPrivacyAction, setPendingPrivacyAction] = useState<
    'gps' | 'manual_coords' | 'next_step' | 'change_mode' | 'map_pick' | null
  >(null);
  const [showManualCoords, setShowManualCoords] = useState<boolean>(false);
  const [manualLatInput, setManualLatInput] = useState<string>(String(initialFormLat));
  const [manualLngInput, setManualLngInput] = useState<string>(String(initialFormLng));

  const initialLocalDateTime = (editingReport?.dateTime || formatLocalDateTime()).slice(0, 16);
  const [dateTime, setDateTime] = useState<string>(initialLocalDateTime);
  const [periodOfDay, setPeriodOfDay] = useState<PeriodOfDay>(
    editingReport?.periodOfDay ?? getPeriodOfDayFromLocalDateTime(initialLocalDateTime)
  );
  const [description, setDescription] = useState<string>(editingReport?.description || '');
  const [aggressorDetails, setAggressorDetails] = useState<string>(editingReport?.aggressorDetails || '');
  const [witnesses, setWitnesses] = useState<string>(editingReport?.witnesses || '');
  const [riskLevel, setRiskLevel] = useState<RiskLevel>(editingReport?.riskLevel ?? 'alto');
  const [secretPin, setSecretPin] = useState<string>(
    editingReport ? editingPin || '' : ''
  );
  const [pinError, setPinError] = useState<string | null>(null);
  const pinInputRef = useRef<HTMLInputElement | null>(null);
  const [attachmentName, setAttachmentName] = useState<string>(editingReport?.attachments?.[0]?.name || '');
  const [isEncrypting, setIsEncrypting] = useState<boolean>(false);
  const [submittedReport, setSubmittedReport] = useState<Report | null>(null);
  const [showSubmittedPin, setShowSubmittedPin] = useState<boolean>(false);
  const [isPostSaveNoticeOpen, setIsPostSaveNoticeOpen] = useState<boolean>(false);
  const confirmationReturnFocusRef = useRef<HTMLButtonElement | null>(null);

  const [savedDraftPrompt, setSavedDraftPrompt] = useState<ReportDraft | null>(null);
  const [draftSavedNotice, setDraftSavedNotice] = useState<string | null>(null);
  const [geoFeedback, setGeoFeedback] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [duplicateConfirmReport, setDuplicateConfirmReport] = useState<Report | null>(null);
  const [consentAccepted, setConsentAccepted] = useState<boolean>(false);
  const [showSaveDraftConfirm, setShowSaveDraftConfirm] = useState<boolean>(false);
  const [ageGateStatus, setAgeGateStatus] = useState<'pending' | 'adult' | 'minor'>(() =>
    editingReport ? 'adult' : 'pending'
  );

  // Sync form state when editingReport changes or check draft for new reports
  useEffect(() => {
    if (editingReport) {
      setAgeGateStatus('adult');
      setStep(1);
      setSubmittedReport(null);
      setShowSubmittedPin(false);
      setIsPostSaveNoticeOpen(false);
      setPinError(null);
      setSavedDraftPrompt(null);
      setIsAnonymous(editingReport.isAnonymous);
      setCategory(editingReport.category);
      setIsOnlineStalking(editingReport.isOnlineStalking ?? (editingReport.locationType === 'internet'));
      setSocialPlatforms(
        editingReport.socialPlatforms?.length
          ? editingReport.socialPlatforms
          : editingReport.socialPlatform
          ? [editingReport.socialPlatform]
          : []
      );
      setSocialPlatformOther(editingReport.socialPlatformOther || '');
      setAggressorProfile(editingReport.aggressorProfile || '');
      setTitle(editingReport.title || '');
      setLocationType(editingReport.locationType);
      setAddress(cleanLocationAddress(editingReport.address, editingReport.city, editingReport.state));
      setCity(editingReport.city || '');
      setState(editingReport.state || 'SC');
      setPointMarked(!editingReport.hideLocation);
      const editFallbackCoords = getCityCenter(editingReport.city);
      const nextEditLat = editingReport.hideLocation ? editFallbackCoords[0] : editingReport.lat;
      const nextEditLng = editingReport.hideLocation ? editFallbackCoords[1] : editingReport.lng;
      setLat(nextEditLat);
      setLng(nextEditLng);
      setRawLat(nextEditLat);
      setRawLng(nextEditLng);
      setManualLatInput(String(nextEditLat));
      setManualLngInput(String(nextEditLng));
      setLocationPrivacyMode(
        editingReport.hideLocation
          ? 'none'
          : editingReport.hasLocationOffset
          ? 'offset'
          : 'exact'
      );
      setLocationOffsetMeters(editingReport.locationOffsetMeters);
      const nextDateTime = (editingReport.dateTime || formatLocalDateTime()).slice(0, 16);
      setDateTime(nextDateTime);
      setPeriodOfDay(editingReport.periodOfDay || getPeriodOfDayFromLocalDateTime(nextDateTime));
      setDescription(editingReport.description || '');
      setAggressorDetails(editingReport.aggressorDetails || '');
      setWitnesses(editingReport.witnesses || '');
      setRiskLevel(editingReport.riskLevel || 'alto');
      setSecretPin(editingPin || '');
      setAttachmentName(editingReport.attachments?.[0]?.name || '');
      return;
    }

    const existingDraft = getReportDraft();
    if (existingDraft) {
      setSavedDraftPrompt(existingDraft);
    }
    // Depende apenas de `editingReport`: limpar `editingPin` no pai após salvar não deve reiniciar o formulário.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editingReport]);

  useEffect(() => {
    if (editingReport && editingPin) {
      setSecretPin(editingPin);
    }
  }, [editingReport, editingPin]);

  // Sync coordinates and detected SC city when opening new report from a map click preload
  useEffect(() => {
    if (editingReport) return;
    if (
      typeof initialLat === 'number' &&
      Number.isFinite(initialLat) &&
      typeof initialLng === 'number' &&
      Number.isFinite(initialLng)
    ) {
      const detectedCity = findNearestCityByCoords(initialLat, initialLng);
      setCity(detectedCity);
      setRawLat(initialLat);
      setRawLng(initialLng);
      setLat(initialLat);
      setLng(initialLng);
      setManualLatInput(String(initialLat));
      setManualLngInput(String(initialLng));
      setPointMarked(true);
      setAddress(cleanLocationAddress(initialAddress));
    }
  }, [initialLat, initialLng, initialAddress, editingReport]);

  // Automatically select identified mode once user finishes authentication
  useEffect(() => {
    if (pendingIdentifiedAuth && user && !user.isAnonymous) {
      setIsAnonymous(false);
      setPendingIdentifiedAuth(false);
      setDraftSavedNotice(`Você entrou como ${user.name}. Seu relato ficará ligado à sua conta, e seu nome não aparece no mapa.`);
      setTimeout(() => setDraftSavedNotice(null), 4000);
    }
  }, [pendingIdentifiedAuth, user]);

  // If user logs out or switches to anonymous while in identified mode, revert safely
  useEffect(() => {
    if (editingReport && editingReport.isAnonymous === false) return;
    if (!isAnonymous && (!user || user.isAnonymous)) {
      setIsAnonymous(true);
    }
  }, [user, isAnonymous, editingReport]);

  const getCurrentDraftObject = (
    reason: 'aggressor_present' | 'quick_exit' | 'user_pause' = 'user_pause'
  ): ReportDraft => ({
    savedAt: new Date().toISOString(),
    step,
    isAnonymous,
    locationMode: locationPrivacyMode === 'none' ? 'fictitious' : 'real_approximate',
    category,
    isOnlineStalking,
    socialPlatform: socialPlatforms[0] || '',
    socialPlatforms,
    socialPlatformOther,
    aggressorProfile,
    title,
    locationType,
    address,
    city,
    state,
    lat,
    lng,
    pointMarked,
    dateTime,
    periodOfDay,
    description,
    aggressorDetails,
    witnesses,
    riskLevel,
    secretPin,
    attachmentName,
    reasonForPause: reason,
    locationPrivacyMode,
    locationOffsetMeters
  });

  // Debounced auto-save for new reports
  useEffect(() => {
    if (isEditMode) return;
    if (
      !submittedReport &&
      (title.trim() ||
        description.trim() ||
        aggressorDetails.trim() ||
        aggressorProfile.trim() ||
        socialPlatforms.length > 0 ||
        step > 1)
    ) {
      const timer = setTimeout(() => {
        saveReportDraft(getCurrentDraftObject('user_pause'), 'session');
      }, 700);
      return () => clearTimeout(timer);
    }
  }, [
    isEditMode,
    step,
    isAnonymous,
    category,
    isOnlineStalking,
    socialPlatforms,
    socialPlatformOther,
    aggressorProfile,
    title,
    locationType,
    address,
    city,
    state,
    lat,
    lng,
    pointMarked,
    dateTime,
    periodOfDay,
    description,
    aggressorDetails,
    witnesses,
    riskLevel,
    secretPin,
    attachmentName,
    locationPrivacyMode,
    locationOffsetMeters,
    submittedReport
  ]);

  const handleApplyDraft = () => {
    if (!savedDraftPrompt) return;
    setStep(savedDraftPrompt.step || 1);
    setIsAnonymous(savedDraftPrompt.isAnonymous ?? true);
    setCategory(savedDraftPrompt.category || 'importunacao_sexual');
    setIsOnlineStalking(savedDraftPrompt.isOnlineStalking ?? false);
    const restoredPlatforms = savedDraftPrompt.socialPlatforms?.length
      ? savedDraftPrompt.socialPlatforms
      : savedDraftPrompt.socialPlatform
      ? [savedDraftPrompt.socialPlatform]
      : [];
    setSocialPlatforms(restoredPlatforms);
    setSocialPlatformOther(savedDraftPrompt.socialPlatformOther || '');
    setAggressorProfile(savedDraftPrompt.aggressorProfile || '');
    setTitle(savedDraftPrompt.title || '');
    setLocationType(savedDraftPrompt.locationType || 'transporte_publico');
    const draftCity = savedDraftPrompt.city || '';
    const draftState = savedDraftPrompt.state || 'SC';
    setAddress(cleanLocationAddress(savedDraftPrompt.address, draftCity, draftState));
    setCity(draftCity);
    setState(draftState);
    const draftCityCenter = getCityCenter(draftCity);
    const draftLat = savedDraftPrompt.lat || draftCityCenter[0];
    const draftLng = savedDraftPrompt.lng || draftCityCenter[1];
    // Rascunhos antigos não guardavam essa informação: consideramos marcado se o ponto difere do centro da cidade.
    setPointMarked(
      savedDraftPrompt.pointMarked ??
        (savedDraftPrompt.locationPrivacyMode !== 'none' &&
          (Math.abs(draftLat - draftCityCenter[0]) > 0.0005 || Math.abs(draftLng - draftCityCenter[1]) > 0.0005))
    );
    setLat(draftLat);
    setLng(draftLng);
    setRawLat(draftLat);
    setRawLng(draftLng);
    setManualLatInput(String(draftLat));
    setManualLngInput(String(draftLng));
    setLocationPrivacyMode(savedDraftPrompt.locationPrivacyMode ?? null);
    setLocationOffsetMeters(savedDraftPrompt.locationOffsetMeters);
    const draftDateTime = (savedDraftPrompt.dateTime || formatLocalDateTime()).slice(0, 16);
    setDateTime(draftDateTime);
    setPeriodOfDay(savedDraftPrompt.periodOfDay || getPeriodOfDayFromLocalDateTime(draftDateTime));
    setDescription(savedDraftPrompt.description || '');
    setAggressorDetails(savedDraftPrompt.aggressorDetails || '');
    setWitnesses(savedDraftPrompt.witnesses || '');
    setRiskLevel(savedDraftPrompt.riskLevel || 'alto');
    setSecretPin('');
    setPinError(null);
    setSavedDraftPrompt(null);
    setDraftSavedNotice('Rascunho restaurado. Você pode continuar de onde parou.');
    setTimeout(() => setDraftSavedNotice(null), 3500);
  };

  const handleDiscardDraft = () => {
    clearReportDraft();
    setSavedDraftPrompt(null);
    setDraftSavedNotice('Rascunho descartado.');
    setTimeout(() => setDraftSavedNotice(null), 3000);
  };

  const handleEmergencyPause = () => {
    if (!isEditMode) {
      const draft = getCurrentDraftObject('aggressor_present');
      saveReportDraft(draft, 'session');
    }
    if (onEmergencyExit) {
      onEmergencyExit();
    } else {
      onCancel();
    }
  };

  const handleNormalSaveDraft = () => {
    setShowSaveDraftConfirm(true);
  };

  const handleConfirmPersistentSaveDraft = () => {
    const draft = getCurrentDraftObject('user_pause');
    saveReportDraft(draft, 'persistent');
    setShowSaveDraftConfirm(false);
    setDraftSavedNotice('Rascunho salvo neste aparelho por até 24 horas.');
    setTimeout(() => {
      onCancel();
    }, 700);
  };

  const handleDeleteAllDrafts = () => {
    clearReportDraft();
    setSavedDraftPrompt(null);
    setShowSaveDraftConfirm(false);
    setDraftSavedNotice('Rascunho apagado.');
    setTimeout(() => setDraftSavedNotice(null), 3000);
  };

  const getSelectedPlatformLabel = (): string => {
    if (socialPlatforms.length === 0) return '';
    return socialPlatforms
      .map((plat) => {
        if (plat === 'outros') {
          return socialPlatformOther.trim()
            ? `Outros (${socialPlatformOther.trim()})`
            : 'Outros aplicativos/redes';
        }
        return SOCIAL_PLATFORM_OPTIONS.find((p) => p.id === plat)?.label || plat;
      })
      .join(', ');
  };

  const toggleSocialPlatform = (plat: SocialPlatformType) => {
    setSocialPlatforms((prev) =>
      prev.includes(plat) ? prev.filter((item) => item !== plat) : [...prev, plat]
    );
  };

  const isDigitalModality =
    category === 'violencia_virtual' ||
    (category === 'perseguicao' && (isOnlineStalking || locationType === 'internet'));

  const isDigitalReportContext = isDigitalModality || locationType === 'internet';

  useEffect(() => {
    if (!isAnonymous && !isDigitalModality && locationPrivacyMode === 'none') {
      setLocationPrivacyMode(null);
    }
  }, [isAnonymous, isDigitalModality, locationPrivacyMode]);

  // Aplica a escolha de aproximado/exato a um ponto. Não mexe no campo de endereço nem na cidade.
  const applyPrivacyToCoords = (baseLat: number, baseLng: number, useOffset: boolean) => {
    setRawLat(baseLat);
    setRawLng(baseLng);
    setManualLatInput(String(baseLat));
    setManualLngInput(String(baseLng));

    if (useOffset) {
      const displaced = applyPrivacyRadiusOffset(baseLat, baseLng, 200, 500);
      setLat(displaced.lat);
      setLng(displaced.lng);
      setLocationPrivacyMode('offset');
      setLocationOffsetMeters(displaced.offsetMeters);
      setGeoFeedback(
        `Mostramos um ponto aproximado (~${displaced.offsetMeters} m), para proteger você.`
      );
    } else {
      setLat(baseLat);
      setLng(baseLng);
      setLocationPrivacyMode('exact');
      setLocationOffsetMeters(undefined);
      setGeoFeedback('O ponto exato escolhido será mantido conforme sua preferência.');
    }
    setTimeout(() => setGeoFeedback(null), 4000);
  };

  // Marca o ponto onde aconteceu. detectCity: atualiza a cidade pelo ponto (GPS/coordenadas).
  const markPointWithPrivacy = (
    baseLat: number,
    baseLng: number,
    useOffset: boolean,
    detectCity: boolean
  ) => {
    if (detectCity) {
      const detectedCity = findNearestCityByCoords(baseLat, baseLng);
      if (detectedCity) {
        setCity(detectedCity);
        setGeoFeedback(
          `Cidade detectada pelo GPS: ${detectedCity}. Confirme se é sua cidade antes de continuar.`
        );
      }
    }
    setPointMarked(true);
    applyPrivacyToCoords(baseLat, baseLng, useOffset);
  };

  // Descarta o ponto marcado e volta para o centro da cidade (respeitando a escolha atual).
  const resetPointToCityCenter = (nextCity: string) => {
    const center = getCityCenter(nextCity);
    setPointMarked(false);
    setRawLat(center[0]);
    setRawLng(center[1]);
    setManualLatInput(String(center[0]));
    setManualLngInput(String(center[1]));
    if (locationPrivacyMode === 'none') {
      setLat(0);
      setLng(0);
    } else if (locationPrivacyMode === 'offset') {
      const displaced = applyPrivacyRadiusOffset(center[0], center[1], 200, 500);
      setLat(displaced.lat);
      setLng(displaced.lng);
      setLocationOffsetMeters(displaced.offsetMeters);
    } else {
      setLat(center[0]);
      setLng(center[1]);
    }
  };

  const handleMapPick = (pickedLat: number, pickedLng: number) => {
    if (locationPrivacyMode === 'none') return;
    if (locationPrivacyMode === null) {
      pendingMapPointRef.current = { lat: pickedLat, lng: pickedLng };
      setPendingPrivacyAction('map_pick');
      return;
    }
    markPointWithPrivacy(pickedLat, pickedLng, locationPrivacyMode === 'offset', false);
  };

  const executeGpsCapture = (useOffset: boolean) => {
    setGeoFeedback(null);
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          markPointWithPrivacy(pos.coords.latitude, pos.coords.longitude, useOffset, true);
        },
        () => {
          setGeoFeedback(
            'Não conseguimos acessar o GPS agora, e tudo bem. Você pode escolher a cidade ou escrever uma referência abaixo.'
          );
        },
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
      );
    } else {
      setGeoFeedback('Este navegador não oferece localização por GPS. Escolha sua cidade abaixo.');
    }
  };

  const handleFetchCurrentLocation = () => {
    setGeoFeedback(null);
    setPendingPrivacyAction('gps');
  };

  const handleToggleManualCoords = () => {
    if (!showManualCoords && locationPrivacyMode === null) {
      setPendingPrivacyAction('manual_coords');
      return;
    }
    setShowManualCoords((prev) => !prev);
  };

  const handleApplyManualCoords = () => {
    const parsedLat = parseFloat(manualLatInput.replace(',', '.'));
    const parsedLng = parseFloat(manualLngInput.replace(',', '.'));
    if (
      Number.isNaN(parsedLat) ||
      Number.isNaN(parsedLng) ||
      parsedLat < -90 ||
      parsedLat > 90 ||
      parsedLng < -180 ||
      parsedLng > 180
    ) {
      setGeoFeedback('Confira os números informados (ex.: Latitude -27.5954 e Longitude -48.5480).');
      return;
    }
    markPointWithPrivacy(parsedLat, parsedLng, locationPrivacyMode === 'offset', true);
  };

  const handlePrivacyDecision = (useOffset: boolean) => {
    const action = pendingPrivacyAction;
    setPendingPrivacyAction(null);

    if (action === 'gps') {
      executeGpsCapture(useOffset);
      return;
    }

    if (action === 'map_pick') {
      const picked = pendingMapPointRef.current;
      pendingMapPointRef.current = null;
      if (picked) {
        markPointWithPrivacy(picked.lat, picked.lng, useOffset, false);
      }
      return;
    }

    if (action === 'manual_coords') {
      setLocationPrivacyMode(useOffset ? 'offset' : 'exact');
      setShowManualCoords(true);
      if (useOffset) {
        applyPrivacyToCoords(rawLat, rawLng, true);
      } else {
        setLat(rawLat);
        setLng(rawLng);
        setLocationOffsetMeters(undefined);
      }
      return;
    }

    if (action === 'change_mode') {
      applyPrivacyToCoords(rawLat, rawLng, useOffset);
      return;
    }

    if (action === 'next_step') {
      applyPrivacyToCoords(rawLat, rawLng, useOffset);
      setStep(3);
    }
  };

  const handleNoLocationDecision = () => {
    const action = pendingPrivacyAction;
    setPendingPrivacyAction(null);
    setLocationPrivacyMode('none');
    setLocationOffsetMeters(undefined);
    setShowManualCoords(false);
    pendingMapPointRef.current = null;
    setPointMarked(false);
    const cityFallback = getCityCenter(city);
    setRawLat(cityFallback[0]);
    setRawLng(cityFallback[1]);
    setLat(0);
    setLng(0);
    setManualLatInput(String(cityFallback[0]));
    setManualLngInput(String(cityFallback[1]));
    setGeoFeedback('Combinado: seu relato será salvo sem marcar nenhum ponto no mapa.');
    setTimeout(() => setGeoFeedback(null), 4000);
    if (action === 'next_step') {
      setStep(3);
    }
  };

  const submitReport = async (bypassDuplicateCheck = false) => {
    setSubmitError(null);
    setPinError(null);

    if (!consentAccepted) {
      setSubmitError('Marque a caixa de consentimento antes de enviar o relato.');
      return;
    }

    if (!editingReport) {
      const newPinValidationError = validateNewReportPin(secretPin);
      if (newPinValidationError) {
        setPinError(newPinValidationError);
        pinInputRef.current?.focus();
        return;
      }

      const lastSubmitRaw = localStorage.getItem('assedioaki_last_report_submit_at');
      const lastSubmitAt = lastSubmitRaw ? Number(lastSubmitRaw) : 0;
      const cooldownMs = 60_000;
      if (Number.isFinite(lastSubmitAt) && lastSubmitAt > 0 && Date.now() - lastSubmitAt < cooldownMs) {
        const remainingSec = Math.ceil((cooldownMs - (Date.now() - lastSubmitAt)) / 1000);
        setSubmitError(
          `Aguarde ${remainingSec} segundos antes de enviar outro relato para evitar envios repetidos.`
        );
        return;
      }

      if (!bypassDuplicateCheck) {
        const isHiddenLoc = locationPrivacyMode === 'none' || !city.trim();
        const duplicate = findDuplicateOwnReport(
          {
            title,
            description,
            city,
            lat: isHiddenLoc ? 0 : lat || rawLat,
            lng: isHiddenLoc ? 0 : lng || rawLng
          },
          ownReports
        );
        if (duplicate) {
          setDuplicateConfirmReport(duplicate);
          return;
        }
      }
    }

    setDuplicateConfirmReport(null);
    setIsEncrypting(true);

    try {
      const protocolId = editingReport
        ? editingReport.id
        : 'ASK-2026-' + Math.floor(10000 + Math.random() * 90000);
      const internalEncryptionKey = editingReport
        ? secretPin.trim() || editingPin.trim()
        : secretPin;
      if (editingReport && !internalEncryptionKey) {
        setSubmitError('Digite o PIN deste relato para salvar as alterações.');
        setIsEncrypting(false);
        return;
      }
      const normalizedPlatforms = socialPlatforms.length > 0 ? socialPlatforms : undefined;
      const normalizedPlatform = socialPlatforms[0] || undefined;
      const normalizedPlatformOther =
        socialPlatforms.includes('outros') && socialPlatformOther.trim()
          ? socialPlatformOther.trim()
          : undefined;
      const normalizedAggressorProfile = aggressorProfile.trim() || undefined;
      const platformLabel = getSelectedPlatformLabel();
      const nowIso = new Date().toISOString();

      const isHiddenLocation = locationPrivacyMode === 'none' || !city.trim();
      let finalLat = lat;
      let finalLng = lng;
      let finalOffsetMeters = locationOffsetMeters;
      const effectivePrivacyMode: 'offset' | 'exact' | 'none' = isHiddenLocation
        ? 'none'
        : locationPrivacyMode ?? (editingReport ? 'exact' : 'offset');

      if (isHiddenLocation) {
        finalLat = 0;
        finalLng = 0;
        finalOffsetMeters = undefined;
      } else if (effectivePrivacyMode === 'offset' && !finalOffsetMeters && !editingReport) {
        const displaced = applyPrivacyRadiusOffset(rawLat, rawLng, 200, 500);
        finalLat = displaced.lat;
        finalLng = displaced.lng;
        finalOffsetMeters = displaced.offsetMeters;
      }

      const sensitiveDataToEncrypt = JSON.stringify({
        title,
        description,
        aggressorDetails,
        socialPlatform: platformLabel || undefined,
        socialPlatforms: normalizedPlatforms,
        socialPlatformOther: normalizedPlatformOther,
        aggressorProfile: normalizedAggressorProfile,
        isOnlineStalking:
          category === 'perseguicao' ? isOnlineStalking || locationType === 'internet' : undefined,
        isAnonymous,
        lat: isHiddenLocation ? null : finalLat,
        lng: isHiddenLocation ? null : finalLng,
        hideLocation: isHiddenLocation ? true : undefined,
        hasLocationOffset: effectivePrivacyMode === 'offset' ? true : undefined,
        locationOffsetMeters: effectivePrivacyMode === 'offset' ? finalOffsetMeters : undefined,
        witnesses,
        userEmail: isAnonymous
          ? 'ANONIMO'
          : user?.email || editingReport?.authorEmail || 'NAO_INFORMADO',
        createdAt: editingReport?.createdAt || nowIso
      });

      const encrypted = await encryptData(sensitiveDataToEncrypt, internalEncryptionKey);

      const privacyNoteSuffix = `${platformLabel ? ` · Aplicativo: ${platformLabel}.` : ''}${
        effectivePrivacyMode === 'offset' && finalOffsetMeters
          ? ` · Ponto aproximado (~${finalOffsetMeters} m).`
          : isHiddenLocation
          ? ' · Sem ponto exibido no mapa.'
          : ''
      }`;

      const savedReport: Report = {
        id: protocolId,
        accessKey: internalEncryptionKey,
        isAnonymous,
        locationMode: isHiddenLocation ? 'fictitious' : 'real_approximate',
        title: title || 'Relato sem título',
        category,
        isOnlineStalking:
          category === 'perseguicao' ? isOnlineStalking || locationType === 'internet' : undefined,
        socialPlatform: normalizedPlatform,
        socialPlatforms: normalizedPlatforms,
        socialPlatformOther: normalizedPlatformOther,
        aggressorProfile: normalizedAggressorProfile,
        locationType,
        address: address.trim(),
        city,
        state,
        lat: finalLat,
        lng: finalLng,
        dateTime,
        periodOfDay,
        description,
        aggressorDetails,
        witnesses,
        riskLevel,
        status: editingReport ? editingReport.status : 'registrada',
        forwardDestination: editingReport?.forwardDestination || 'Central 180 / Delegacia Virtual SC',
        createdAt: editingReport?.createdAt || nowIso,
        updatedAt: nowIso,
        encryptedPayload: JSON.stringify(encrypted),
        encryptionHash: encrypted.hash,
        hasLocationOffset: effectivePrivacyMode === 'offset',
        locationOffsetMeters: effectivePrivacyMode === 'offset' ? finalOffsetMeters : undefined,
        hideLocation: isHiddenLocation ? true : undefined,
        registeredByCurrentUser: true,
        authorUserId: !isAnonymous
          ? user && !user.isAnonymous
            ? user.id
            : editingReport?.authorUserId
          : undefined,
        authorEmail: !isAnonymous
          ? user && !user.isAnonymous
            ? user.email
            : editingReport?.authorEmail
          : undefined,
        comments: editingReport?.comments,
        timeline: editingReport
          ? [
              ...(editingReport.timeline || []),
              {
                id: 'tl-' + Date.now(),
                date: nowIso,
                title: 'Relato atualizado por você',
                note: `Informações editadas por você${privacyNoteSuffix}`,
                actor: 'Usuária'
              }
            ]
          : [
              {
                id: 'tl-' + Date.now(),
                date: nowIso,
                title: 'Relato salvo no aplicativo',
                note: `Salvo sob o código ${protocolId}${privacyNoteSuffix}`,
                actor: 'Sistema AssédioAki'
              }
            ],
        attachments: editingReport?.attachments
          ? editingReport.attachments
          : attachmentName
          ? [
              {
                id: 'att-1',
                name: attachmentName,
                size: '1.8 MB',
                type: 'image/jpeg'
              }
            ]
          : []
      };

      if (editingReport && onUpdateSuccess) {
        const updatedOk = await onUpdateSuccess(savedReport, internalEncryptionKey);
        if (updatedOk === false) {
          setSubmitError('Esse PIN não confere. Tente de novo, sem pressa.');
          return;
        }
        setShowSubmittedPin(false);
        setIsPostSaveNoticeOpen(
          shouldOpenPostReportNotice({ isEditMode: true, saveSucceeded: true })
        );
        setSubmittedReport(savedReport);
      } else {
        const savedOk = await onSubmitSuccess(savedReport);
        if (savedOk === false || typeof savedOk === 'string') {
          setSubmitError(
            typeof savedOk === 'string'
              ? savedOk
              : 'Não conseguimos enviar agora. Seus dados não foram perdidos. Tente de novo em instantes.'
          );
          return;
        }
        localStorage.setItem('assedioaki_last_report_submit_at', String(Date.now()));
        clearReportDraft();
        setShowSubmittedPin(false);
        setSubmittedReport(savedReport);
        setIsPostSaveNoticeOpen(
          shouldOpenPostReportNotice({ isEditMode: false, saveSucceeded: true })
        );
      }
    } catch {
      setSubmitError(
        'Não conseguimos enviar agora. Seus dados não foram perdidos. Tente de novo em instantes.'
      );
    } finally {
      setIsEncrypting(false);
    }
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitReport(false);
  };

  const renderDigitalPlatformFields = () => (
    <div className="p-4 bg-[#faf8fb] border border-[#ddd1ea] rounded-xl space-y-3.5">
      <div className="flex items-start gap-2.5">
        <div className="p-2 rounded-xl bg-[#f3eef8] text-[#5B3A7E] border border-[#ddd1ea] shrink-0">
          <Globe className="w-4 h-4" aria-hidden="true" />
        </div>
        <div>
          <h4 className="text-sm sm:text-sm font-semibold text-[#261d2e]">
            Onde isso aconteceu na internet? (opcional)
          </h4>
          <p className="text-sm text-[#5a4e66] mt-0.5 leading-relaxed">
            Se quiser, marque a rede social ou aplicativo e o perfil usado pela pessoa. Seu nome não aparece no mapa.
          </p>
        </div>
      </div>

      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-1">
          <span className="block text-sm font-semibold text-[#261d2e]">
            Qual rede social ou aplicativo?
          </span>
          <span className="text-sm text-[#5B3A7E]">Pode marcar mais de um</span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {SOCIAL_PLATFORM_OPTIONS.map((opt) => {
            const isSelected = socialPlatforms.includes(opt.id);
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => toggleSocialPlatform(opt.id)}
                aria-pressed={isSelected}
                className={`min-h-[40px] px-3 py-2 rounded-xl border text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap flex items-center justify-center gap-1.5 ${
                  isSelected
                    ? 'bg-[#5B3A7E] text-white border-[#5B3A7E]'
                    : 'bg-white border-[#e6dfee] text-[#493d54] hover:bg-[#f3eef8]'
                }`}
              >
                {isSelected && <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
                <span>{opt.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {socialPlatforms.includes('outros') && (
        <div className="space-y-1">
          <label htmlFor="report-social-other" className="block text-sm font-semibold text-[#261d2e]">
            Qual outro aplicativo, site ou jogo?
          </label>
          <input
            id="report-social-other"
            type="text"
            value={socialPlatformOther}
            onChange={(e) => setSocialPlatformOther(e.target.value)}
            placeholder="Ex: TikTok, X (Twitter), Tinder, e-mail, SMS..."
            className="w-full min-h-[42px] px-3.5 py-2 bg-white border border-[#e6dfee] rounded-xl text-sm sm:text-sm text-[#261d2e]"
          />
        </div>
      )}

      <div className="space-y-1">
        <label
          htmlFor="report-aggressor-profile"
          className="block text-sm font-semibold text-[#261d2e] flex items-center gap-1.5"
        >
          <AtSign className="w-3.5 h-3.5 text-[#b05c72] shrink-0" aria-hidden="true" />
          <span>Perfil, @usuário ou número usado (opcional)</span>
        </label>
        <input
          id="report-aggressor-profile"
          type="text"
          value={aggressorProfile}
          onChange={(e) => setAggressorProfile(e.target.value)}
          placeholder="Ex: @perfil_suspeito, link do perfil ou telefone..."
          className="w-full min-h-[42px] px-3.5 py-2 bg-white border border-[#e6dfee] rounded-xl text-sm sm:text-sm text-[#261d2e]"
        />
        <p className="text-sm text-[#5a4e66] leading-snug">
          Se informado, esse perfil aparece parcialmente protegido em <strong>Mais → Perfis denunciados</strong> para ajudar outras mulheres, sem nunca mostrar quem enviou.
        </p>
      </div>
    </div>
  );

  return (
    <div className="bg-white border border-[#e6dfee] rounded-2xl max-w-3xl mx-auto p-5 sm:p-8 space-y-6">
      <LocationPrivacyModal
        isOpen={pendingPrivacyAction !== null}
        context="report"
        showNoLocationOption={isAnonymous || isDigitalModality}
        onConfirmOffset={() => handlePrivacyDecision(true)}
        onConfirmExact={() => handlePrivacyDecision(false)}
        onConfirmNoLocation={handleNoLocationDecision}
        onCancel={() => setPendingPrivacyAction(null)}
      />

      {/* Header with Pause & Quick Disguise */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#efe9f4] pb-4">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-xl bg-[#f3eef8] text-[#5B3A7E] flex items-center justify-center shrink-0">
            <Shield className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <h1 className="text-xl font-semibold text-[#261d2e] font-heading flex items-center gap-2 flex-wrap">
              <span>{isEditMode ? 'Editar meu relato' : 'Contar o que aconteceu'}</span>
              {editingReport && (
                <span className="text-sm font-mono text-[#4f3461] bg-[#f3eef8] border border-[#ddd1ea] px-2.5 py-0.5 rounded-lg">
                  {editingReport.id}
                </span>
              )}
            </h1>
            <p className="text-sm sm:text-sm text-[#5a4e66]">
              {isEditMode
                ? 'Ajuste o que precisar, no seu tempo, e salve novamente.'
                : 'Você pode usar sem se identificar · O rascunho automático fica apenas nesta aba'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {!submittedReport && (
            <>
              <button
                type="button"
                onClick={handleEmergencyPause}
                className="min-h-[44px] px-3.5 py-2 bg-[#fbf2f4] hover:bg-[#f4dfe5] text-[#7f3347] font-semibold text-sm rounded-xl inline-flex items-center gap-1.5 transition-colors cursor-pointer border border-[#e7cbd3]"
                title="Salvar rascunho e disfarçar tela imediatamente"
              >
                <EyeOff className="w-4 h-4" aria-hidden="true" />
                <span>Pausar e disfarçar tela</span>
              </button>

              {!isEditMode && ageGateStatus === 'adult' && (
                <>
                  <button
                    type="button"
                    onClick={handleNormalSaveDraft}
                    className="min-h-[44px] px-3.5 py-2 bg-[#faf8fb] hover:bg-[#f3eef8] text-[#4f3461] text-sm font-medium rounded-xl inline-flex items-center gap-1.5 transition-colors cursor-pointer border border-[#e6dfee]"
                  >
                    <PauseCircle className="w-4 h-4" aria-hidden="true" />
                    <span>Salvar rascunho</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDeleteAllDrafts}
                    className="min-h-[44px] px-3.5 py-2 bg-white hover:bg-[#FDEEF2] text-[#7A1F38] text-sm font-medium rounded-xl inline-flex items-center gap-1.5 transition-colors cursor-pointer border border-[#e7cbd3]"
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                    <span>Apagar rascunho</span>
                  </button>
                </>
              )}
            </>
          )}

          <button
            type="button"
            onClick={onCancel}
            className="min-h-[44px] px-3.5 py-2 text-sm font-medium text-[#5a4e66] hover:text-[#261d2e] bg-[#faf8fb] hover:bg-[#f3eef8] border border-[#e6dfee] rounded-xl transition-colors cursor-pointer"
          >
            {isEditMode && !submittedReport ? 'Cancelar edição' : 'Voltar'}
          </button>
        </div>
      </div>

      {showSaveDraftConfirm && !submittedReport && !isEditMode && (
        <div
          role="alertdialog"
          aria-labelledby="save-draft-confirm-title"
          className="p-4 sm:p-5 bg-[#fef9ee] border-2 border-[#ebd7aa] rounded-2xl space-y-3"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-5 h-5 text-[#8a6116] shrink-0 mt-0.5" aria-hidden="true" />
            <div className="space-y-1 text-sm text-[#4f3a12] leading-relaxed">
              <p id="save-draft-confirm-title" className="font-semibold">
                Quem usar este aparelho poderá ler o rascunho. Salvar mesmo assim?
              </p>
              <p>
                Ele ficará guardado neste navegador por até 24 horas (sem o seu PIN).
              </p>
            </div>
          </div>
          <div className="flex flex-wrap justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowSaveDraftConfirm(false)}
              className="min-h-[44px] px-4 py-2 bg-white hover:bg-[#faf8fb] text-[#493d54] border border-[#ddd1ea] rounded-xl text-sm font-medium cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={handleConfirmPersistentSaveDraft}
              className="min-h-[44px] px-4 py-2 bg-[#5B3A7E] hover:bg-[#492D66] text-white rounded-xl text-sm font-semibold cursor-pointer"
            >
              Salvar
            </button>
          </div>
        </div>
      )}

      {draftSavedNotice && (
        <div className="p-3 bg-[#f1f6f3] border border-[#cde0d4] rounded-xl text-sm sm:text-sm text-[#26543b] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{draftSavedNotice}</span>
          </div>
          <button
            type="button"
            onClick={() => setDraftSavedNotice(null)}
            aria-label="Fechar aviso"
            className="min-w-[36px] min-h-[36px] flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {!isEditMode && !submittedReport && ageGateStatus === 'pending' && (
        <div className="p-5 sm:p-6 bg-[#faf8fb] border-2 border-[#ddd1ea] rounded-2xl space-y-5">
          <div className="flex items-start gap-3">
            <div className="p-2.5 bg-[#f3eef8] text-[#5B3A7E] rounded-xl border border-[#ddd1ea] shrink-0">
              <HeartHandshake className="w-6 h-6" aria-hidden="true" />
            </div>
            <div className="space-y-1.5">
              <h2 className="text-xl font-bold text-[#261d2e] font-heading">
                Você tem 18 anos ou mais?
              </h2>
              <p className="text-sm sm:text-base text-[#4B3D57] leading-relaxed">
                Qualquer pessoa pode consultar o mapa, as orientações e os telefones de apoio. Para publicar um relato no site, é preciso ter 18 anos ou mais.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setAgeGateStatus('adult')}
              className="min-h-14 px-5 py-3 rounded-xl bg-[#5B3A7E] hover:bg-[#492D66] text-white font-semibold text-base cursor-pointer transition-colors"
            >
              Sim, tenho 18 anos ou mais
            </button>
            <button
              type="button"
              onClick={() => setAgeGateStatus('minor')}
              className="min-h-14 px-5 py-3 rounded-xl bg-white hover:bg-[#f3eef8] text-[#261d2e] border-2 border-[#ddd1ea] font-semibold text-base cursor-pointer transition-colors"
            >
              Não, tenho menos de 18 anos
            </button>
          </div>
        </div>
      )}

      {!isEditMode && !submittedReport && ageGateStatus === 'minor' && (
        <div className="p-5 sm:p-6 bg-[#f3eef8] border-2 border-[#ddd1ea] rounded-2xl space-y-5">
          <div className="flex items-start gap-3">
            <div className="p-2.5 bg-white text-[#5B3A7E] rounded-xl border border-[#ddd1ea] shrink-0">
              <HeartHandshake className="w-6 h-6" aria-hidden="true" />
            </div>
            <div className="space-y-2">
              <h2 className="text-xl font-bold text-[#261d2e] font-heading">
                Você não está sozinha
              </h2>
              <p className="text-base text-[#261d2e] leading-relaxed">
                Você não tem culpa e não precisa resolver isso sozinha. Fale com uma pessoa adulta de confiança. Ligue ou mande mensagem para o Disque 100, procure o Conselho Tutelar ou, em perigo, ligue 190.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <a
              href="tel:100"
              className="min-h-14 px-4 py-3 rounded-xl bg-[#5B3A7E] hover:bg-[#492D66] text-white font-semibold text-base inline-flex items-center justify-center gap-2 transition-colors"
            >
              <PhoneCall className="w-5 h-5 shrink-0" aria-hidden="true" />
              <span>Ligar Disque 100</span>
            </a>

            <a
              href="tel:190"
              className="min-h-14 px-4 py-3 rounded-xl bg-[#FDEEF2] hover:bg-[#f9dce4] border-2 border-[#9B2C4A] text-[#7A1F38] font-semibold text-base inline-flex items-center justify-center gap-2 transition-colors"
            >
              <PhoneCall className="w-5 h-5 shrink-0" aria-hidden="true" />
              <span>Em perigo: ligar 190</span>
            </a>

            {onGoToLocator && (
              <button
                type="button"
                onClick={onGoToLocator}
                className="min-h-14 px-4 py-3 rounded-xl bg-white hover:bg-[#faf8fb] border-2 border-[#ddd1ea] text-[#261d2e] font-semibold text-base inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <MapPin className="w-5 h-5 text-[#5B3A7E] shrink-0" aria-hidden="true" />
                <span>Lugares de ajuda</span>
              </button>
            )}

            {onEmergencyExit && (
              <button
                type="button"
                onClick={onEmergencyExit}
                className="min-h-14 px-4 py-3 rounded-xl bg-white hover:bg-[#FDEEF2] border-2 border-[#9B2C4A] text-[#7A1F38] font-semibold text-base inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <EyeOff className="w-5 h-5 shrink-0" aria-hidden="true" />
                <span>Sair rápido</span>
              </button>
            )}
          </div>
        </div>
      )}

      {(isEditMode || submittedReport || ageGateStatus === 'adult') && (
        <>
      {savedDraftPrompt && !submittedReport && !isEditMode && (
        <div className="p-4 sm:p-5 bg-[#f3eef8] border border-[#ddd1ea] rounded-2xl space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1">
              <h2 className="text-sm font-semibold text-[#261d2e]">
                Você tem um rascunho salvo ({`Etapa ${savedDraftPrompt.step} de 4`})
              </h2>
              <p className="text-sm text-[#5a4e66]">
                Salvo em {new Date(savedDraftPrompt.savedAt).toLocaleString('pt-BR')} ·{' '}
                {savedDraftPrompt.title || 'Relato em andamento'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSavedDraftPrompt(null)}
              aria-label="Fechar aviso de rascunho"
              className="min-w-[36px] min-h-[36px] flex items-center justify-center text-[#5a4e66] hover:text-[#261d2e] cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleApplyDraft}
              className="min-h-[44px] px-4 py-2 bg-[#5B3A7E] hover:bg-[#492D66] text-white font-semibold text-sm sm:text-sm rounded-xl inline-flex items-center gap-2 transition-colors cursor-pointer"
            >
              <Play className="w-4 h-4" aria-hidden="true" />
              <span>Continuar rascunho</span>
            </button>

            <button
              type="button"
              onClick={handleDiscardDraft}
              className="min-h-[44px] px-3.5 py-2 bg-white hover:bg-[#fbf2f4] text-[#5a4e66] hover:text-[#7f3347] text-sm sm:text-sm font-medium rounded-xl inline-flex items-center gap-1.5 transition-colors cursor-pointer border border-[#e6dfee]"
            >
              <Trash2 className="w-4 h-4" aria-hidden="true" />
              <span>Descartar</span>
            </button>
          </div>
        </div>
      )}

      {submitError && (
        <div className="p-3 bg-[#fbf2f4] border border-[#e7cbd3] rounded-xl text-sm sm:text-sm text-[#7f3347] flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{submitError}</span>
        </div>
      )}

      {!submittedReport ? (
        <form onSubmit={handleFormSubmit} className="space-y-6">
          {/* Progress Bar */}
          <div className="space-y-2">
            <div className="grid grid-cols-4 gap-2 text-sm font-medium text-[#4B3D57]">
              {[
                { num: 1, label: '1. Tipo' },
                { num: 2, label: '2. Onde aconteceu' },
                { num: 3, label: '3. Relato' },
                { num: 4, label: isEditMode ? '4. Salvar' : '4. Proteção' }
              ].map((st) =>
                isEditMode ? (
                  <button
                    key={st.num}
                    type="button"
                    onClick={() => setStep(st.num)}
                    className={`text-left cursor-pointer transition-colors hover:text-[#4f3461] ${
                      step >= st.num ? 'text-[#5B3A7E] font-semibold' : ''
                    }`}
                  >
                    {st.label}
                  </button>
                ) : (
                  <span key={st.num} className={step >= st.num ? 'text-[#5B3A7E] font-semibold' : ''}>
                    {st.label}
                  </span>
                )
              )}
            </div>
            <div className="w-full bg-[#efe9f4] h-2 rounded-full overflow-hidden">
              <div
                className="bg-[#5B3A7E] h-full transition-all duration-300"
                style={{ width: `${(step / 4) * 100}%` }}
              />
            </div>
          </div>

          {/* STEP 1 */}
          {step === 1 && (
            <div className="space-y-5">
              <div>
                <span className="block text-sm font-semibold text-[#261d2e] mb-2">
                  Como você prefere contar?
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setIsAnonymous(true)}
                    aria-pressed={isAnonymous}
                    className={`p-4 rounded-xl border text-left transition-colors cursor-pointer ${
                      isAnonymous
                        ? 'bg-[#f3eef8] border-[#5B3A7E] text-[#261d2e] ring-1 ring-[#5B3A7E]'
                        : 'bg-[#faf8fb] border-[#e6dfee] text-[#5a4e66]'
                    }`}
                  >
                    <div className="flex items-center gap-2 font-semibold text-sm text-[#261d2e]">
                      <EyeOff className="w-4 h-4 text-[#5B3A7E]" aria-hidden="true" />
                      <span>Sem me identificar</span>
                    </div>
                    <p className="text-sm text-[#5a4e66] mt-1">
                      Nenhum nome ou e-mail pessoal fica ligado ao seu relato. Ninguém vai saber que foi você.
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      if (!user || user.isAnonymous) {
                        if (!isEditMode) {
                          saveReportDraft(getCurrentDraftObject('user_pause'), 'session');
                        }
                        setPendingIdentifiedAuth(true);
                        if (onRequireAuth) {
                          onRequireAuth();
                        }
                        return;
                      }
                      setIsAnonymous(false);
                    }}
                    aria-pressed={!isAnonymous}
                    className={`p-4 rounded-xl border text-left transition-colors cursor-pointer ${
                      !isAnonymous
                        ? 'bg-[#f3eef8] border-[#5B3A7E] text-[#261d2e] ring-1 ring-[#5B3A7E]'
                        : 'bg-[#faf8fb] border-[#e6dfee] text-[#5a4e66]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 font-semibold text-sm text-[#261d2e]">
                      <span className="flex items-center gap-2">
                        <UserCheck className="w-4 h-4 text-[#5B3A7E]" aria-hidden="true" />
                        <span>Com meu perfil</span>
                      </span>
                      {(!user || user.isAnonymous) && (
                        <span className="text-sm font-medium bg-white text-[#4f3461] px-2 py-0.5 rounded-lg border border-[#ddd1ea]">
                          Pede login
                        </span>
                      )}
                    </div>
                    <p className="text-sm text-[#5a4e66] mt-1">
                      {user && !user.isAnonymous
                        ? `Conectada como ${user.name}. Seu nome não aparece no mapa.`
                        : 'Se preferir vincular à sua conta, abriremos o login e voltaremos direto para cá.'}
                    </p>
                  </button>
                </div>
              </div>

              <div>
                <span className="block text-sm font-semibold text-[#261d2e] mb-2">
                  O que você viveu? (escolha a opção mais parecida)
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      if (category !== 'importunacao_sexual' && category !== 'estupro') {
                        setCategory('importunacao_sexual');
                      }
                    }}
                    aria-pressed={category === 'importunacao_sexual' || category === 'estupro'}
                    className={`p-3.5 rounded-xl border text-left transition-colors cursor-pointer ${
                      category === 'importunacao_sexual' || category === 'estupro'
                        ? 'bg-[#f3eef8] border-[#5B3A7E] text-[#261d2e] ring-1 ring-[#5B3A7E]'
                        : 'bg-[#faf8fb] hover:bg-[#f3eef8]/50 border-[#e6dfee] text-[#493d54]'
                    }`}
                  >
                    <span className="text-sm sm:text-sm font-semibold block text-[#261d2e]">
                      Importunação sexual ou estupro
                    </span>
                    <span className="text-sm text-[#5a4e66] block mt-1 leading-snug">
                      Toques sem permissão, beijos forçados ou ato sexual mediante força ou ameaça.
                    </span>
                  </button>

                  {(
                    [
                      {
                        id: 'assedio_sexual',
                        title: 'Assédio sexual',
                        desc: 'Chantagem ou pressão sexual em relação de trabalho ou ensino.'
                      },
                      {
                        id: 'assedio_moral',
                        title: 'Assédio moral',
                        desc: 'Humilhações repetidas, gritos ou isolamento no trabalho ou estudo.'
                      },
                      {
                        id: 'perseguicao',
                        title: 'Perseguição (Stalking)',
                        desc: 'Vigília constante, mensagens insistentes ou perseguição.'
                      },
                      {
                        id: 'violencia_psicologica',
                        title: 'Violência psicológica',
                        desc: 'Ameaças, controle, manipulação ou intimidação emocional.'
                      },
                      {
                        id: 'violencia_virtual',
                        title: 'Violência virtual',
                        desc: 'Ameaça ou divulgação de fotos íntimas e ataques online.'
                      }
                    ] as const
                  ).map((item) => {
                    const isSelected = category === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setCategory(item.id);
                          if (item.id === 'violencia_virtual') {
                            setLocationType('internet');
                          }
                        }}
                        aria-pressed={isSelected}
                        className={`p-3.5 rounded-xl border text-left transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-[#f3eef8] border-[#5B3A7E] text-[#261d2e] ring-1 ring-[#5B3A7E]'
                            : 'bg-[#faf8fb] hover:bg-[#f3eef8]/50 border-[#e6dfee] text-[#493d54]'
                        }`}
                      >
                        <span className="text-sm sm:text-sm font-semibold block text-[#261d2e]">
                          {item.title}
                        </span>
                        <span className="text-sm text-[#5a4e66] block mt-1 leading-snug">
                          {item.desc}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Sub-choice for Importunação sexual vs Estupro */}
              {(category === 'importunacao_sexual' || category === 'estupro') && (
                <div className="p-4 bg-[#faf8fb] border border-[#e6dfee] rounded-xl space-y-2.5">
                  <span className="block text-sm font-semibold text-[#261d2e]">
                    Qual destas duas opções se aproxima mais do que aconteceu?
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => setCategory('importunacao_sexual')}
                      aria-pressed={category === 'importunacao_sexual'}
                      className={`p-3.5 rounded-xl border text-sm transition-colors cursor-pointer text-left ${
                        category === 'importunacao_sexual'
                          ? 'bg-[#f3eef8] border-[#5B3A7E] text-[#261d2e] ring-1 ring-[#5B3A7E]'
                          : 'bg-white border-[#e6dfee] text-[#493d54] hover:bg-[#f3eef8]/40'
                      }`}
                    >
                      <span className="font-semibold text-[#261d2e] block">Importunação sexual</span>
                      <span className="block text-sm text-[#5a4e66] mt-1 leading-snug">
                        Toques sem permissão, beijo forçado ou gestos obscenos, sem uso de violência física grave.
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setCategory('estupro')}
                      aria-pressed={category === 'estupro'}
                      className={`p-3.5 rounded-xl border text-sm transition-colors cursor-pointer text-left ${
                        category === 'estupro'
                          ? 'bg-[#fbf2f4] border-[#b05c72] text-[#261d2e] ring-1 ring-[#b05c72]'
                          : 'bg-white border-[#e6dfee] text-[#493d54] hover:bg-[#fbf2f4]/40'
                      }`}
                    >
                      <span className="font-semibold text-[#261d2e] block">Estupro</span>
                      <span className="block text-sm text-[#5a4e66] mt-1 leading-snug">
                        Ato sexual forçado com violência física, grave ameaça ou quando você não tinha condições de consentir.
                      </span>
                    </button>
                  </div>
                </div>
              )}

              {/* Sub-choice for Perseguição (Presencial vs Online) */}
              {category === 'perseguicao' && (
                <div className="p-4 bg-[#faf8fb] border border-[#e6dfee] rounded-xl space-y-2.5">
                  <span className="block text-sm font-semibold text-[#261d2e]">
                    Essa perseguição aconteceu pessoalmente ou pela internet?
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => setIsOnlineStalking(false)}
                      aria-pressed={!isOnlineStalking}
                      className={`min-h-[44px] px-3.5 py-2.5 rounded-xl border text-sm font-semibold transition-colors cursor-pointer flex items-center justify-center gap-2 ${
                        !isOnlineStalking
                          ? 'bg-[#5B3A7E] text-white border-[#5B3A7E]'
                          : 'bg-white border-[#e6dfee] text-[#493d54] hover:bg-[#f3eef8]'
                      }`}
                    >
                      <MapPin className="w-4 h-4" aria-hidden="true" />
                      <span>Pessoalmente (na rua, trabalho, etc.)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsOnlineStalking(true);
                        setLocationType('internet');
                      }}
                      aria-pressed={isOnlineStalking}
                      className={`min-h-[44px] px-3.5 py-2.5 rounded-xl border text-sm font-semibold transition-colors cursor-pointer flex items-center justify-center gap-2 ${
                        isOnlineStalking
                          ? 'bg-[#5B3A7E] text-white border-[#5B3A7E]'
                          : 'bg-white border-[#e6dfee] text-[#493d54] hover:bg-[#f3eef8]'
                      }`}
                    >
                      <Globe className="w-4 h-4" aria-hidden="true" />
                      <span>Pela internet ou redes sociais</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Digital platform fields in Step 1 */}
              {(category === 'violencia_virtual' || (category === 'perseguicao' && isOnlineStalking)) &&
                renderDigitalPlatformFields()}

              <div>
                <label htmlFor="report-title-input" className="block text-sm font-semibold text-[#261d2e] mb-1">
                  Resumo curto da situação
                </label>
                <p id="report-title-visibility" className="mb-1.5 text-sm text-[#5a4e66] leading-relaxed">
                  Título e descrição são públicos no mapa. Não escreva nomes, telefones ou endereços. Máximo de 120 caracteres ({title.length}/120).
                </p>
                <input
                  id="report-title-input"
                  aria-describedby="report-title-visibility"
                  type="text"
                  maxLength={120}
                  required
                  placeholder={
                    isDigitalReportContext
                      ? 'Ex: Mensagens insistentes e ameaças por perfil no Instagram'
                      : 'Ex: Abordagem insistente no ponto de ônibus do Centro'
                  }
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2 bg-[#faf8fb] border border-[#e6dfee] rounded-xl text-sm text-[#261d2e]"
                />
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="button"
                  disabled={!title.trim()}
                  onClick={() => setStep(2)}
                  className="min-h-[44px] px-5 py-2.5 bg-[#5B3A7E] hover:bg-[#492D66] text-white font-semibold text-sm rounded-xl inline-flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
                >
                  <span>Próximo passo</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          )}

          {/* STEP 2 — Location & Date */}
          {step === 2 && (
            <div className="space-y-5">
              <div className="p-4 rounded-xl bg-[#f3eef8] border border-[#ddd1ea] text-sm sm:text-sm text-[#493d54] leading-relaxed">
                <strong className="text-[#261d2e] block mb-1">
                  Onde aconteceu
                </strong>
                Marque o lugar onde aconteceu, que pode ser diferente de onde você está agora. Mostramos um ponto aproximado por padrão para proteger você — ou, se preferir, você pode deixar o relato sem marcar localização no mapa.
              </div>

              <div>
                <label htmlFor="report-location-type" className="block text-sm font-semibold text-[#261d2e] mb-1">
                  Que tipo de lugar era?
                </label>
                <select
                  id="report-location-type"
                  value={locationType}
                  onChange={(e) => {
                    const nextLoc = e.target.value as LocationType;
                    setLocationType(nextLoc);
                    if (nextLoc === 'internet' && category === 'perseguicao') {
                      setIsOnlineStalking(true);
                    }
                  }}
                  className="w-full min-h-[44px] px-3.5 py-2 bg-[#faf8fb] border border-[#e6dfee] rounded-xl text-sm text-[#261d2e]"
                >
                  <option value="transporte_publico">Transporte público (ônibus, terminal)</option>
                  <option value="via_publica">Via pública (rua, praça, calçada)</option>
                  <option value="trabalho">Ambiente de trabalho</option>
                  <option value="escola_universidade">Escola ou universidade</option>
                  <option value="evento_festa">Evento, festa ou show</option>
                  <option value="internet">Ambiente virtual / redes sociais</option>
                  <option value="local_privado">Local privado / residência</option>
                  <option value="outro">Outro local</option>
                </select>
              </div>

              {isDigitalReportContext && renderDigitalPlatformFields()}

              <div>
                <label htmlFor="report-city-select" className="block text-sm font-semibold text-[#261d2e] mb-1">
                  Cidade onde aconteceu{isDigitalReportContext ? ' (opcional)' : ''}
                </label>
                <select
                  id="report-city-select"
                  value={city}
                  required={!isDigitalReportContext}
                  onChange={(e) => {
                    const newCity = e.target.value;
                    setCity(newCity);
                    // Ao trocar a cidade, o ponto marcado antes deixa de valer.
                    resetPointToCityCenter(newCity);
                  }}
                  className="w-full min-h-[44px] px-3 py-2 bg-[#faf8fb] border border-[#e6dfee] rounded-xl text-sm text-[#261d2e] cursor-pointer"
                >
                  <option value="">Escolha a cidade onde aconteceu</option>
                  {SC_CITIES_NAMES.map((cName) => (
                    <option key={cName} value={cName}>
                      {cName} (SC)
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                  <span className="block text-sm font-semibold text-[#261d2e]">
                    Toque no mapa onde aconteceu (opcional)
                  </span>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={handleToggleManualCoords}
                      className="text-sm text-[#5a4e66] hover:text-[#4f3461] underline cursor-pointer font-medium"
                    >
                      {showManualCoords ? 'Ocultar coordenadas' : 'Digitar coordenadas'}
                    </button>
                    <button
                      type="button"
                      onClick={handleFetchCurrentLocation}
                      className="text-sm text-[#5B3A7E] hover:text-[#4f3461] inline-flex items-center gap-1 cursor-pointer font-semibold"
                    >
                      <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Estou no local agora</span>
                    </button>
                  </div>
                </div>

                {locationPrivacyMode === 'none' ? (
                  <p className="p-3 rounded-xl bg-[#faf8fb] border border-[#e6dfee] text-sm text-[#5a4e66] leading-relaxed">
                    Você escolheu deixar o relato sem ponto no mapa. Se mudar de ideia, toque em “Trocar opção” logo abaixo.
                  </p>
                ) : !city ? (
                  <p className="p-3 rounded-xl bg-[#faf8fb] border border-[#e6dfee] text-sm text-[#5a4e66] leading-relaxed">
                    Escolha a cidade acima para ver o mapa e marcar onde aconteceu.
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    <LocationPickerMap
                      center={getCityCenter(city)}
                      point={pointMarked ? { lat: rawLat, lng: rawLng } : null}
                      onPick={handleMapPick}
                    />
                    <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-[#5a4e66]">
                      <span>
                        {pointMarked
                          ? 'Ponto marcado. Toque em outro lugar para mudar.'
                          : `Se não marcar, usamos o centro de ${city}.`}
                      </span>
                      {pointMarked && (
                        <button
                          type="button"
                          onClick={() => resetPointToCityCenter(city)}
                          className="text-sm font-semibold text-[#4f3461] hover:text-[#261d2e] underline cursor-pointer"
                        >
                          Tirar o ponto
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>

              <div>
                <label htmlFor="report-address-input" className="block text-sm font-semibold text-[#261d2e] mb-1">
                  Bairro ou ponto de referência
                </label>

                <p id="report-address-visibility" className="mb-1.5 text-sm text-[#5a4e66] leading-relaxed">
                  Isso ficará visível no mapa. Não escreva nomes, telefones, endereço completo ou nada que identifique você ou outra pessoa. Máximo de 200 caracteres ({address.length}/200).
                </p>
                <input
                  id="report-address-input"
                  aria-describedby="report-address-visibility"
                  type="text"
                  maxLength={200}
                  required={locationPrivacyMode !== 'none' && !isDigitalReportContext && !isAnonymous}
                  placeholder={
                    locationPrivacyMode === 'none'
                      ? 'Bairro ou referência (opcional)'
                      : 'Evite colocar o número exato de casa; informe apenas bairro ou ponto de referência'
                  }
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2 bg-[#faf8fb] border border-[#e6dfee] rounded-xl text-sm text-[#261d2e]"
                />

                {geoFeedback && (
                  <div className="mt-2 p-3 bg-white border border-[#ddd1ea] rounded-xl text-sm text-[#4f3461] flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{geoFeedback}</span>
                  </div>
                )}

                {/* Privacy mode status card */}
                <div
                  className={`mt-2.5 p-3 rounded-xl border text-sm flex flex-wrap items-center justify-between gap-2 ${
                    locationPrivacyMode === 'offset'
                      ? 'bg-[#f1f6f3] border-[#cde0d4] text-[#26543b]'
                      : locationPrivacyMode === 'none'
                      ? 'bg-[#fbf2f4] border-[#e7cbd3] text-[#7f3347]'
                      : 'bg-[#faf8fb] border-[#e6dfee] text-[#493d54]'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>
                      {locationPrivacyMode === 'offset'
                        ? `Ponto aproximado ativo (~${locationOffsetMeters || 300} m), para proteger seu endereço.`
                        : locationPrivacyMode === 'none'
                        ? 'Sem ponto no mapa: seu relato não mostrará coordenadas no Mapa de Calor.'
                        : locationPrivacyMode === 'exact'
                        ? 'Ponto exato escolhido por você.'
                        : 'Ao avançar ou usar o GPS, perguntaremos como você prefere proteger seu endereço.'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPendingPrivacyAction('change_mode')}
                    className="text-sm font-semibold text-[#4f3461] hover:text-[#261d2e] underline cursor-pointer shrink-0"
                  >
                    {locationPrivacyMode ? 'Trocar opção' : 'Escolher agora'}
                  </button>
                </div>

                {showManualCoords && (
                  <div className="mt-2.5 p-3.5 bg-[#faf8fb] border border-[#e6dfee] rounded-xl space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-1 text-sm">
                      <span className="font-semibold text-[#261d2e]">Coordenadas informadas</span>
                      <span className="text-[#5a4e66]">
                        {locationPrivacyMode === 'offset'
                          ? `No mapa (aproximado): (${lat.toFixed(4)}, ${lng.toFixed(4)})`
                          : `No mapa: (${lat}, ${lng})`}
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <input
                        type="text"
                        value={manualLatInput}
                        onChange={(e) => setManualLatInput(e.target.value)}
                        placeholder="Latitude (ex: -27.5954)"
                        className="min-h-[40px] px-3 py-1.5 bg-white border border-[#e6dfee] rounded-xl text-sm text-[#261d2e]"
                      />
                      <input
                        type="text"
                        value={manualLngInput}
                        onChange={(e) => setManualLngInput(e.target.value)}
                        placeholder="Longitude (ex: -48.5480)"
                        className="min-h-[40px] px-3 py-1.5 bg-white border border-[#e6dfee] rounded-xl text-sm text-[#261d2e]"
                      />
                      <button
                        type="button"
                        onClick={handleApplyManualCoords}
                        className="min-h-[40px] px-3 py-1.5 bg-[#5B3A7E] hover:bg-[#492D66] text-white font-semibold text-sm rounded-xl transition-colors cursor-pointer"
                      >
                        Aplicar
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <div>
                <label htmlFor="report-period-select" className="block text-sm font-semibold text-[#261d2e] mb-1">
                  Horário aproximado
                </label>
                <select
                  id="report-period-select"
                  value={periodOfDay}
                  onChange={(e) => setPeriodOfDay(e.target.value as 'manha' | 'tarde' | 'noite' | 'madrugada')}
                  className="w-full sm:w-72 min-h-[44px] px-3 py-2 bg-[#faf8fb] border border-[#e6dfee] rounded-xl text-sm text-[#261d2e]"
                >
                  <option value="manha">Manhã (06h às 12h)</option>
                  <option value="tarde">Tarde (12h às 18h)</option>
                  <option value="noite">Noite (18h às 00h)</option>
                  <option value="madrugada">Madrugada (00h às 06h)</option>
                </select>
              </div>

              <div>
                <label htmlFor="report-datetime" className="block text-sm font-semibold text-[#261d2e] mb-1">
                  Data e hora aproximada
                </label>
                <input
                  id="report-datetime"
                  type="datetime-local"
                  value={dateTime}
                  onChange={(e) => {
                    const nextValue = e.target.value;
                    setDateTime(nextValue);
                    if (nextValue) {
                      setPeriodOfDay(getPeriodOfDayFromLocalDateTime(nextValue));
                    }
                  }}
                  className="w-full sm:w-72 min-h-[44px] px-3 py-2 bg-[#faf8fb] border border-[#e6dfee] rounded-xl text-sm text-[#261d2e]"
                />
              </div>

              <div className="flex justify-between pt-2">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="min-h-[44px] px-4 py-2 bg-[#faf8fb] hover:bg-[#f3eef8] text-[#4f3461] border border-[#e6dfee] rounded-xl text-sm font-medium inline-flex items-center gap-2 cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                  <span>Voltar</span>
                </button>
                <button
                  type="button"
                  disabled={
                    (!city && !isDigitalReportContext) ||
                    (!isAnonymous &&
                      !address.trim() &&
                      locationPrivacyMode !== 'none' &&
                      !(isDigitalReportContext && (socialPlatforms.length > 0 || aggressorProfile.trim() !== '')))
                  }
                  onClick={() => {
                    if (!city && isDigitalReportContext) {
                      // Relato virtual sem cidade: não há ponto para mostrar no mapa.
                      setLocationPrivacyMode('none');
                      setLocationOffsetMeters(undefined);
                      setPointMarked(false);
                      setLat(0);
                      setLng(0);
                      setStep(3);
                      return;
                    }
                    if (locationPrivacyMode === null) {
                      setPendingPrivacyAction('next_step');
                    } else {
                      setStep(3);
                    }
                  }}
                  className="min-h-[44px] px-5 py-2.5 bg-[#5B3A7E] hover:bg-[#492D66] text-white font-semibold text-sm rounded-xl inline-flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
                >
                  <span>Próximo passo</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          )}

          {/* STEP 3 */}
          {step === 3 && (
            <div className="space-y-5">
              <div className="p-3.5 rounded-xl bg-[#f3eef8] border border-[#ddd1ea] text-sm text-[#493d54] leading-relaxed flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 text-[#5B3A7E] shrink-0 mt-0.5" aria-hidden="true" />
                <span id="report-description-visibility">
                  Título e descrição são públicos no mapa. Não escreva nomes, telefones ou endereços.
                </span>
              </div>

              <div>
                <label htmlFor="report-description" className="block text-sm font-semibold text-[#261d2e] mb-1">
                  Conte o que aconteceu, no seu tempo
                </label>
                <textarea
                  id="report-description"
                  aria-describedby="report-description-visibility"
                  rows={4}
                  maxLength={2000}
                  required
                  placeholder="Escreva do seu jeito, apenas o que se sentir confortável em contar..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full p-3.5 bg-[#faf8fb] border border-[#e6dfee] rounded-xl text-sm text-[#261d2e] leading-relaxed"
                />
                <p className="mt-1 text-sm text-[#5a4e66]">
                  Máximo de 2.000 caracteres ({description.length}/2.000).
                </p>
              </div>

              <div>
                <label htmlFor="report-aggressor" className="block text-sm font-semibold text-[#261d2e] mb-1">
                  Sobre quem fez isso (opcional)
                </label>
                <input
                  id="report-aggressor"
                  type="text"
                  maxLength={500}
                  placeholder="Ex: roupas, linha de ônibus, função no local ou se era alguém conhecido"
                  value={aggressorDetails}
                  onChange={(e) => setAggressorDetails(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2 bg-[#faf8fb] border border-[#e6dfee] rounded-xl text-sm text-[#261d2e]"
                />
                <p className="mt-1 text-sm text-[#5a4e66]">
                  Protegido com o seu PIN. Máximo de 500 caracteres ({aggressorDetails.length}/500).
                </p>
              </div>

              <div>
                <label htmlFor="report-witnesses" className="block text-sm font-semibold text-[#261d2e] mb-1">
                  Alguém viu ou havia câmeras por perto? (opcional)
                </label>
                <input
                  id="report-witnesses"
                  type="text"
                  maxLength={500}
                  placeholder="Ex: motorista, colegas, câmeras próximas"
                  value={witnesses}
                  onChange={(e) => setWitnesses(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2 bg-[#faf8fb] border border-[#e6dfee] rounded-xl text-sm text-[#261d2e]"
                />
                <p className="mt-1 text-sm text-[#5a4e66]">
                  Protegido com o seu PIN. Máximo de 500 caracteres ({witnesses.length}/500).
                </p>
              </div>

              <div>
                <span className="block text-sm font-semibold text-[#261d2e] mb-2">
                  Como você se sentiu em relação à sua segurança?
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {(
                    [
                      {
                        id: 'baixo',
                        label: 'Baixo',
                        desc: 'Comentário ou abordagem isolada.'
                      },
                      {
                        id: 'medio',
                        label: 'Médio',
                        desc: 'Situação repetida ou constrangimento contínuo.'
                      },
                      {
                        id: 'grave',
                        label: 'Grave',
                        desc: 'Contato físico, ameaça direta ou perseguição.'
                      }
                    ] as const
                  ).map((lvl) => {
                    const isSelected =
                      lvl.id === 'grave'
                        ? riskLevel === 'grave' || riskLevel === 'alto' || riskLevel === 'urgente'
                        : lvl.id === 'medio'
                        ? riskLevel === 'medio' || riskLevel === 'moderado'
                        : riskLevel === 'baixo' || riskLevel === 'leve';

                    return (
                      <button
                        key={lvl.id}
                        type="button"
                        onClick={() => setRiskLevel(lvl.id)}
                        aria-pressed={isSelected}
                        className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                          isSelected
                            ? lvl.id === 'grave'
                              ? 'bg-[#fbf2f4] border-[#b05c72] text-[#261d2e] ring-1 ring-[#b05c72]'
                              : 'bg-[#f3eef8] border-[#5B3A7E] text-[#261d2e] ring-1 ring-[#5B3A7E]'
                            : 'bg-[#faf8fb] border-[#e6dfee] text-[#493d54]'
                        }`}
                      >
                        <span className="text-sm font-semibold block">{lvl.label}</span>
                        <span className="text-sm text-[#5a4e66] block mt-0.5">{lvl.desc}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex justify-between pt-2">
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="min-h-[44px] px-4 py-2 bg-[#faf8fb] hover:bg-[#f3eef8] text-[#4f3461] border border-[#e6dfee] rounded-xl text-sm font-medium inline-flex items-center gap-2 cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                  <span>Voltar</span>
                </button>
                <button
                  type="button"
                  disabled={!description.trim()}
                  onClick={() => setStep(4)}
                  className="min-h-[44px] px-5 py-2.5 bg-[#5B3A7E] hover:bg-[#492D66] text-white font-semibold text-sm rounded-xl inline-flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
                >
                  <span>Próximo passo</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          )}

          {/* STEP 4 */}
          {step === 4 && (
            <div className="space-y-5">
              <div className="p-4 sm:p-5 bg-[#f3eef8] border border-[#ddd1ea] rounded-xl space-y-2.5">
                <div className="flex items-center gap-2 text-[#4f3461] font-semibold text-sm">
                  <Lock className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Como seus dados são usados</span>
                </div>
                <p className="text-sm sm:text-sm text-[#493d54] leading-relaxed">
                  Localização escolhida:{' '}
                  <strong>
                    {locationPrivacyMode === 'none' || !city
                      ? 'Sem ponto no mapa (apenas relato)'
                      : locationPrivacyMode === 'offset'
                      ? `Ponto aproximado em ${city} (~${locationOffsetMeters || 300} m)`
                      : pointMarked
                      ? `Ponto exato marcado em ${city} (${state})`
                      : `Centro de ${city} (${state})`}
                  </strong>
                  .
                </p>
                <p className="text-sm sm:text-sm text-[#493d54] leading-relaxed">
                  O título, o relato, a cidade e o local aparecem para quem visita o site, para que outras mulheres possam se apoiar. Seu nome e e-mail, as informações sobre quem fez isso e as testemunhas não aparecem no mapa. O seu PIN serve para consultar, editar e apagar este relato quando quiser em <strong>Menu → Meus relatos</strong>.
                </p>
              </div>

              <div>
                <label htmlFor="report-pin-input" className="block text-sm font-semibold text-[#261d2e] mb-1">
                  {editingReport
                    ? 'Digite o PIN deste relato para salvar as alterações'
                    : 'Escolha um PIN de 6 números para abrir este relato depois'}
                </label>
                <input
                  ref={pinInputRef}
                  id="report-pin-input"
                  type="password"
                  inputMode="numeric"
                  autoComplete="new-password"
                  minLength={editingReport ? undefined : 6}
                  maxLength={6}
                  required
                  aria-invalid={Boolean(pinError)}
                  aria-describedby={pinError ? 'report-pin-error' : undefined}
                  value={secretPin}
                  onInvalid={(e) => {
                    if (!editingReport) {
                      e.preventDefault();
                      setPinError(validateNewReportPin(secretPin));
                    }
                  }}
                  onChange={(e) => {
                    const nextPin = editingReport
                      ? e.target.value.slice(0, 6)
                      : e.target.value.replace(/\D/g, '').slice(0, 6);
                    setSecretPin(nextPin);
                    if (pinError) {
                      setPinError(null);
                    }
                  }}
                  className="w-full sm:w-48 min-h-[44px] px-3.5 py-2 bg-[#faf8fb] border border-[#ddd1ea] rounded-xl text-base font-semibold text-center text-[#261d2e] tracking-widest"
                />
                {pinError && (
                  <p
                    id="report-pin-error"
                    role="alert"
                    className="mt-2 p-3 bg-[#fbf2f4] border border-[#e7cbd3] rounded-xl text-sm text-[#7f3347] flex items-center gap-2 leading-relaxed"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{pinError}</span>
                  </p>
                )}
              </div>

              <div className="p-3.5 bg-[#faf8fb] border border-[#e6dfee] rounded-xl text-sm text-[#5a4e66] leading-relaxed">
                <strong className="text-[#261d2e] block mb-0.5">Bom saber</strong>
                Este relato ajuda você a guardar informações e fortalece o mapa de segurança, mas não vai automaticamente para a polícia. Se quiser denunciar oficialmente, você pode ligar 180, 181, 190 ou usar a Delegacia Virtual.
              </div>

              {duplicateConfirmReport && (
                <div
                  role="alertdialog"
                  aria-labelledby="duplicate-report-alert-title"
                  className="p-4 bg-[#fef9ee] border border-[#ebd7aa] rounded-xl space-y-3"
                >
                  <div className="flex items-start gap-2.5">
                    <AlertTriangle className="w-4 h-4 text-[#8a6116] shrink-0 mt-0.5" aria-hidden="true" />
                    <div className="space-y-1 text-sm text-[#4f3a12] leading-relaxed">
                      <p id="duplicate-report-alert-title" className="font-semibold">
                        Você já tem um relato igual neste local ({duplicateConfirmReport.id}).
                      </p>
                      <p>
                        Tem certeza de que quer enviar de novo? Se foi um clique repetido, clique em Cancelar.
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setDuplicateConfirmReport(null)}
                      className="min-h-[38px] px-3.5 py-1.5 bg-white hover:bg-[#faf8fb] text-[#493d54] border border-[#ddd1ea] rounded-lg text-sm font-medium cursor-pointer"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      disabled={isEncrypting}
                      onClick={() => {
                        void submitReport(true);
                      }}
                      className="min-h-[38px] px-3.5 py-1.5 bg-[#5B3A7E] hover:bg-[#492D66] text-white rounded-lg text-sm font-semibold cursor-pointer disabled:opacity-50"
                    >
                      Enviar mesmo assim
                    </button>
                  </div>
                </div>
              )}

              <label className="flex items-start gap-3 p-3.5 bg-[#faf8fb] hover:bg-[#f3eef8]/60 border-2 border-[#ddd1ea] rounded-xl cursor-pointer transition-colors">
                <input
                  type="checkbox"
                  checked={consentAccepted}
                  onChange={(e) => setConsentAccepted(e.target.checked)}
                  required
                  className="mt-1 w-4 h-4 accent-[#5B3A7E] rounded shrink-0"
                />
                <span className="text-sm text-[#261d2e] leading-relaxed select-none">
                  Tenho 18 anos ou mais e autorizo o AssédioAki a tratar as informações deste
                  relato, inclusive dados sensíveis. Sei que o título, a descrição, a cidade e o
                  local ficam visíveis para quem visita o site. Li a{' '}
                  {onOpenLegalDoc ? (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        onOpenLegalDoc('privacy');
                      }}
                      className="font-semibold text-[#5B3A7E] underline hover:text-[#492D66] cursor-pointer"
                    >
                      Política de Privacidade
                    </button>
                  ) : (
                    <strong>Política de Privacidade</strong>
                  )}{' '}
                  e os{' '}
                  {onOpenLegalDoc ? (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        onOpenLegalDoc('terms');
                      }}
                      className="font-semibold text-[#5B3A7E] underline hover:text-[#492D66] cursor-pointer"
                    >
                      Termos de Uso
                    </button>
                  ) : (
                    <strong>Termos de Uso</strong>
                  )}
                  .
                </span>
              </label>

              <div className="flex justify-between pt-2">
                <button
                  type="button"
                  onClick={() => setStep(3)}
                  className="min-h-[44px] px-4 py-2 bg-[#faf8fb] hover:bg-[#f3eef8] text-[#4f3461] border border-[#e6dfee] rounded-xl text-sm font-medium inline-flex items-center gap-2 cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                  <span>Voltar</span>
                </button>

                <button
                  type="submit"
                  disabled={isEncrypting || !consentAccepted}
                  className="min-h-[44px] px-6 py-2.5 bg-[#5B3A7E] hover:bg-[#492D66] text-white font-semibold text-sm rounded-xl inline-flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
                >
                  <Send className="w-4 h-4" aria-hidden="true" />
                  <span>
                    {isEncrypting
                      ? 'Salvando...'
                      : isEditMode
                      ? 'Salvar alterações'
                      : 'Salvar relato'}
                  </span>
                </button>
              </div>
            </div>
          )}
        </form>
      ) : (
        <div className="space-y-6 text-center py-4">
          <div className="w-14 h-14 bg-[#f1f6f3] text-[#26543b] rounded-full flex items-center justify-center mx-auto border border-[#cde0d4]">
            <CheckCircle2 className="w-8 h-8" aria-hidden="true" />
          </div>

          <div className="space-y-1">
            <p className="text-sm font-semibold text-[#26543b]">
              {isEditMode ? 'Alterações salvas' : 'Relato salvo'}
            </p>
            <h2 className="text-2xl font-semibold text-[#261d2e] font-heading">
              {isEditMode ? 'Seu relato foi atualizado' : 'Guarde o código do seu relato'}
            </h2>
          </div>

          <div className="p-5 bg-[#faf8fb] border border-[#e6dfee] rounded-2xl max-w-md mx-auto space-y-2.5">
            <p className="text-sm text-[#5a4e66]">Código do relato:</p>
            <div className="text-2xl font-mono font-bold text-[#4f3461] tracking-wider bg-white py-2.5 px-4 rounded-xl border border-[#ddd1ea]">
              {submittedReport.id}
            </div>
            <div className="flex items-center justify-center gap-1.5 text-sm text-[#5a4e66]">
              <span>PIN escolhido:</span>
              <strong className="text-[#261d2e] font-mono tracking-widest">
                {showSubmittedPin
                  ? submittedReport.accessKey
                  : '•'.repeat(Math.max(4, submittedReport.accessKey.length))}
              </strong>
              <button
                type="button"
                onClick={() => setShowSubmittedPin((prev) => !prev)}
                aria-label={showSubmittedPin ? 'Ocultar PIN' : 'Mostrar PIN'}
                title={showSubmittedPin ? 'Ocultar PIN' : 'Mostrar PIN'}
                className="p-1 rounded-lg text-[#5a4e66] hover:text-[#261d2e] hover:bg-[#efe9f4] transition-colors cursor-pointer inline-flex items-center justify-center"
              >
                {showSubmittedPin ? (
                  <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                ) : (
                  <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                )}
              </button>
            </div>
            <p className="text-sm font-medium text-[#4f3461]">
              Anote o código e o PIN agora em um lugar seguro: por segurança, a lista de Meus relatos neste aparelho some ao fechar a aba ou o navegador, e não mostramos o PIN de novo.
            </p>
            <p className="text-sm text-[#4B3D57]">
              Enquanto esta aba estiver aberta, você também pode consultar, editar ou apagar este relato em <strong>Mais → Meus relatos</strong>.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3">
            {onOpenMyReports && (
              <button
                type="button"
                onClick={onOpenMyReports}
                className="min-h-[44px] px-5 py-2.5 bg-[#f3eef8] hover:bg-[#e6dfee] text-[#4f3461] border border-[#ddd1ea] font-semibold text-sm rounded-xl inline-flex items-center gap-2 transition-colors cursor-pointer"
              >
                <FileText className="w-4 h-4" aria-hidden="true" />
                <span>Meus relatos</span>
              </button>
            )}

            {onGoToTrack && (
              <button
                type="button"
                onClick={() => onGoToTrack(submittedReport.id)}
                className="min-h-[44px] px-5 py-2.5 bg-[#5B3A7E] hover:bg-[#492D66] text-white font-semibold text-sm rounded-xl inline-flex items-center gap-2 transition-colors cursor-pointer"
              >
                <FileSearch className="w-4 h-4" aria-hidden="true" />
                <span>Acompanhar meu relato</span>
              </button>
            )}

            <button
              ref={confirmationReturnFocusRef}
              type="button"
              onClick={onCancel}
              className="min-h-[44px] px-5 py-2.5 bg-[#faf8fb] hover:bg-[#f3eef8] text-[#4f3461] border border-[#ddd1ea] font-medium text-sm rounded-xl transition-colors cursor-pointer"
            >
              Voltar
            </button>
          </div>

          <PostReportNoticeModal
            isOpen={isPostSaveNoticeOpen}
            onClose={() => setIsPostSaveNoticeOpen(false)}
            fallbackReturnFocusRef={confirmationReturnFocusRef}
          />
        </div>
      )}
        </>
      )}
    </div>
  );
};
