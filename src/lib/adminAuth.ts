import { User } from '../types';
import { supabase } from './supabase';
import { addAccessLog } from './accessLogs';

const LEGACY_ADMIN_STORAGE_KEY = 'assedioaki_admin_config';

export const OFFICIAL_ADMIN_EMAILS = new Set([
  'admin@assedioaki.com.br',
  'contato@assedioaki.com.br'
]);

export const isOfficialAdminEmail = (email?: string | null): boolean => {
  const normalized = (email || '').trim().toLowerCase();
  return OFFICIAL_ADMIN_EMAILS.has(normalized);
};

// Purge any legacy client-side plaintext admin config from older builds
try {
  localStorage.removeItem(LEGACY_ADMIN_STORAGE_KEY);
} catch {
  // ignore storage restrictions
}

const INITIAL_USERS: User[] = [
  {
    id: 'usr-admin-1',
    name: 'Administrador Geral SC',
    email: 'admin@assedioaki.com.br',
    isAnonymous: false,
    role: 'admin',
    authProvider: 'email',
    declarationAcceptedAt: '2026-08-01T08:00:00.000Z',
    createdAt: '2026-08-01T08:00:00.000Z',
    status: 'ativo'
  },
  {
    id: 'usr-google-maria',
    name: 'Maria Clara Silva',
    email: 'maria.clara@gmail.com',
    isAnonymous: false,
    role: 'user',
    authProvider: 'google',
    declarationAcceptedAt: '2026-09-12T14:22:10.000Z',
    createdAt: '2026-09-12T14:20:00.000Z',
    status: 'ativo'
  },
  {
    id: 'usr-reg-amanda',
    name: 'Amanda R.',
    email: 'amanda.rodrigues@hotmail.com',
    isAnonymous: false,
    role: 'user',
    authProvider: 'email',
    declarationAcceptedAt: '2026-09-20T10:15:00.000Z',
    createdAt: '2026-09-20T10:14:00.000Z',
    status: 'ativo'
  }
];

export const verifyAdminCredentials = async (
  emailInput: string,
  passwordInput: string
): Promise<{ success: boolean; user?: User; message?: string }> => {
  const normalizedInput = emailInput.trim().toLowerCase();
  const targetEmail =
    normalizedInput === 'admin' ? 'admin@assedioaki.com.br' : normalizedInput;

  if (!isOfficialAdminEmail(targetEmail)) {
    return {
      success: false,
      message: 'E-mail ou senha de administrador incorretos.'
    };
  }

  if (!supabase) {
    return {
      success: false,
      message: 'Serviço de autenticação indisponível no momento.'
    };
  }

  const { data, error } = await supabase.auth.signInWithPassword({
    email: targetEmail,
    password: passwordInput
  });

  if (error || !data?.user) {
    await addAccessLog(
      `Tentativa de Login Administrativo Recusada (${targetEmail})`,
      'Tentativa Admin',
      targetEmail,
      'admin',
      'bloqueado'
    );
    return {
      success: false,
      message: 'E-mail ou senha de administrador incorretos.'
    };
  }

  const adminUser: User = {
    id: data.user.id,
    name:
      data.user.user_metadata?.full_name ||
      data.user.user_metadata?.name ||
      'Administrador Geral SC',
    email: data.user.email || targetEmail,
    isAnonymous: false,
    role: 'admin',
    authProvider: 'email',
    declarationAcceptedAt: new Date().toISOString(),
    createdAt: data.user.created_at || new Date().toISOString(),
    status: 'ativo'
  };

  await saveRegisteredUser(adminUser);
  return { success: true, user: adminUser };
};

export const changeAdminPassword = async (
  currentPasswordInput: string,
  newPasswordInput: string,
  adminEmailInput?: string | null
): Promise<{ success: boolean; message: string }> => {
  if (!supabase) {
    return {
      success: false,
      message: 'Conexão com o servidor Supabase indisponível.'
    };
  }

  if (!newPasswordInput || newPasswordInput.trim().length < 6) {
    return {
      success: false,
      message: 'A nova senha deve possuir no mínimo 6 caracteres.'
    };
  }

  const emailToVerify = (adminEmailInput || 'admin@assedioaki.com.br')
    .trim()
    .toLowerCase();

  // Re-authenticate current password on Supabase server before updating
  const { error: verifyError } = await supabase.auth.signInWithPassword({
    email: emailToVerify,
    password: currentPasswordInput
  });

  if (verifyError) {
    return {
      success: false,
      message: 'A senha atual informada está incorreta.'
    };
  }

  const { error: updateError } = await supabase.auth.updateUser({
    password: newPasswordInput.trim()
  });

  if (updateError) {
    return {
      success: false,
      message: 'Não foi possível atualizar a senha no servidor. Tente uma senha mais forte.'
    };
  }

  await addAccessLog(
    'Alteração de Senha do Administrador Realizada no Servidor',
    'Administrador Geral SC',
    emailToVerify,
    'admin',
    'sucesso'
  );
  return {
    success: true,
    message: 'Senha de administrador atualizada com segurança no servidor!'
  };
};

export const getRegisteredUsers = (): User[] => {
  try {
    const raw = localStorage.getItem('assedioaki_db_users');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {}
  return INITIAL_USERS;
};

export const saveRegisteredUser = async (user: User): Promise<void> => {
  const current = getRegisteredUsers();
  const existingIndex = current.findIndex(
    (u) => u.email.toLowerCase() === user.email.toLowerCase()
  );

  let updated: User[];
  if (existingIndex >= 0) {
    updated = [...current];
    updated[existingIndex] = { ...current[existingIndex], ...user };
  } else {
    const userWithMeta: User = {
      ...user,
      createdAt: user.createdAt || new Date().toISOString(),
      status: user.status || 'ativo'
    };
    updated = [userWithMeta, ...current];
  }

  try {
    localStorage.setItem('assedioaki_db_users', JSON.stringify(updated));
  } catch {}

  if (supabase) {
    const { error } = await supabase.from('users').upsert({
      id: user.id,
      name: user.name,
      email: user.email,
      avatar: user.avatar || null,
      is_anonymous: user.isAnonymous,
      declaration_accepted_at: user.declarationAcceptedAt,
      auth_provider: user.authProvider,
      role: user.role || 'user',
      status: user.status || 'ativo'
    });
    if (error) {
      console.error('Erro ao salvar usuária no Supabase:', error.message);
    }
  }
};

export const toggleUserBlockStatus = async (userId: string): Promise<User[]> => {
  const current = getRegisteredUsers();
  let targetNewStatus: 'ativo' | 'bloqueado' | null = null;
  const updated: User[] = current.map((u) => {
    if (u.id === userId) {
      const newStatus: 'ativo' | 'bloqueado' = u.status === 'bloqueado' ? 'ativo' : 'bloqueado';
      targetNewStatus = newStatus;
      return { ...u, status: newStatus };
    }
    return u;
  });

  if (supabase && targetNewStatus) {
    const { error } = await supabase
      .from('users')
      .update({ status: targetNewStatus })
      .eq('id', userId);
    if (error) {
      console.error('Erro ao atualizar status da usuária no Supabase:', error.message);
    }
  }

  try {
    localStorage.setItem('assedioaki_db_users', JSON.stringify(updated));
  } catch {}
  return updated;
};

export const deleteUserById = async (userId: string): Promise<User[]> => {
  const current = getRegisteredUsers();
  const updated = current.filter((u) => u.id !== userId);
  try {
    localStorage.setItem('assedioaki_db_users', JSON.stringify(updated));
  } catch {}

  if (supabase) {
    const { error } = await supabase.from('users').delete().eq('id', userId);
    if (error) {
      console.error('Erro ao excluir usuária no Supabase:', error.message);
    }
  }
  return updated;
};

export const isUserBlocked = (email: string): boolean => {
  const users = getRegisteredUsers();
  const found = users.find((u) => u.email.toLowerCase() === email.toLowerCase());
  return found?.status === 'bloqueado';
};
