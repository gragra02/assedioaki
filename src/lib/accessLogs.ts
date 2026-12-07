import { AccessLog } from '../types';
import { supabase } from './supabase';

const LOGS_STORAGE_KEY = 'assedioaki_access_logs';

export const getSystemTimeZone = (): string => {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const offsetMin = new Date().getTimezoneOffset();
    const offsetHours = -offsetMin / 60;
    const offsetStr = offsetHours >= 0 ? `+${offsetHours}` : `${offsetHours}`;
    return `${tz} (UTC${offsetStr})`;
  } catch {
    return 'America/Sao_Paulo (UTC-3)';
  }
};

export const getClientIp = (): string => {
  return 'Local (dispositivo)';
};

const REMOVED_EXAMPLE_LOG_IDS = new Set(['log-101', 'log-102']);

export const getAccessLogs = (): AccessLog[] => {
  try {
    const raw = localStorage.getItem(LOGS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.filter(
          (item: AccessLog) => Boolean(item?.id) && !REMOVED_EXAMPLE_LOG_IDS.has(item.id)
        );
      }
    }
  } catch {}
  return [];
};

export const addAccessLog = async (
  action: string,
  userName = 'Visitante Anônima',
  userEmail = 'anonimo@assedioaki.com.br',
  userRole: 'admin' | 'user' | 'anonymous' = 'anonymous',
  status: 'sucesso' | 'aviso' | 'bloqueado' = 'sucesso'
): Promise<AccessLog[]> => {
  const currentLogs = getAccessLogs();
  const newLog: AccessLog = {
    id: 'log-' + Date.now() + '-' + Math.floor(Math.random() * 1000),
    timestamp: new Date().toISOString(),
    userName,
    userEmail,
    userRole,
    action,
    ip: getClientIp(),
    timeZone: getSystemTimeZone(),
    location: 'Santa Catarina, Brasil',
    device: navigator.userAgent.includes('Mobile') ? 'Mobile Device' : 'Desktop Browser',
    status
  };

  const updated = [newLog, ...currentLogs];
  try {
    localStorage.setItem(LOGS_STORAGE_KEY, JSON.stringify(updated));
  } catch {}

  if (supabase) {
    const { error } = await supabase.from('access_logs').insert({
      id: newLog.id,
      timestamp: newLog.timestamp,
      user_name: newLog.userName,
      user_email: newLog.userEmail || null,
      user_role: newLog.userRole,
      action: newLog.action,
      ip: newLog.ip,
      time_zone: newLog.timeZone,
      location: newLog.location,
      device: newLog.device,
      status: newLog.status
    });
    if (error) {
      console.error('Erro ao registrar log de acesso no Supabase:', error.message);
    }
  }

  return updated;
};

export const clearAccessLogs = async (): Promise<AccessLog[]> => {
  try {
    localStorage.removeItem(LOGS_STORAGE_KEY);
  } catch {}

  if (supabase) {
    const { error } = await supabase.from('access_logs').delete().neq('id', '');
    if (error) {
      console.error('Erro ao limpar logs de acesso no Supabase:', error.message);
    }
  }

  return [];
};

export const exportAccessLogsToCSV = (customLogs?: AccessLog[]): void => {
  const logs = customLogs ?? getAccessLogs();
  let csvContent = 'data:text/csv;charset=utf-8,ID,Data/Hora,Utilizador,Email,Papel,Acao,IP,Fuso Horario,Localizacao,Dispositivo,Status\n';

  logs.forEach(l => {
    const row = [
      l.id,
      l.timestamp,
      `"${l.userName}"`,
      `"${l.userEmail || ''}"`,
      l.userRole,
      `"${l.action}"`,
      l.ip,
      `"${l.timeZone}"`,
      `"${l.location}"`,
      `"${l.device}"`,
      l.status
    ].join(',');
    csvContent += row + '\n';
  });

  const encodedUri = encodeURI(csvContent);
  const link = document.createElement('a');
  link.setAttribute('href', encodedUri);
  link.setAttribute('download', `relatorio_auditoria_assedioaki_${new Date().toISOString().slice(0, 10)}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
};