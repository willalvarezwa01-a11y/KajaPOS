import React, { useState } from 'react';
import {
  CalendarClock,
  Check,
  Copy,
  KeyRound,
  Lock,
  ShieldAlert,
  ShieldCheck,
  Users,
} from 'lucide-react';
import type { LicenseEvaluation, Tenant } from '../types/pos';
import { formatShortDate } from '../utils/posMath';

interface LicenseStatusViewProps {
  tenant: Tenant;
  evaluation: LicenseEvaluation;
  memberCount: number;
}

export const LicenseStatusView: React.FC<LicenseStatusViewProps> = ({
  tenant,
  evaluation,
  memberCount,
}) => {
  const [copied, setCopied] = useState(false);

  const isLifetime = tenant.plan === 'vitalicio';
  const isSuspended = evaluation.reason === 'suspended';
  const isExpired = evaluation.reason === 'expired';
  const isExpiringSoon = evaluation.usable && !isLifetime && evaluation.daysLeft !== null && evaluation.daysLeft <= 7;

  const planLabel =
    tenant.plan === 'vitalicio'
      ? 'Vitalicio'
      : tenant.plan === 'anual'
      ? 'Anual'
      : 'Mensual';

  const totalCycleDays = tenant.plan === 'anual' ? 365 : 30;
  const progressPercent = isLifetime
    ? 100
    : !evaluation.usable || evaluation.daysLeft === null
    ? 0
    : Math.max(4, Math.min(100, Math.round((evaluation.daysLeft / totalCycleDays) * 100)));

  const statusHeadline = isSuspended
    ? 'Licencia cerrada por administrador'
    : isExpired
    ? 'Licencia vencida'
    : isLifetime
    ? 'Licencia vitalicia activa'
    : evaluation.daysLeft === 0
    ? 'Tu licencia vence hoy'
    : `${evaluation.daysLeft} ${evaluation.daysLeft === 1 ? 'día restante' : 'días restantes'}`;

  const statusSubtext = isSuspended
    ? 'Tu punto de venta está pausado temporalmente. Comunícate con tu administrador para reactivar el acceso.'
    : isExpired
    ? `Tu vigencia terminó el ${formatShortDate(tenant.expiresAt)}. Comunícate con tu administrador para renovar tu periodo.`
    : isLifetime
    ? 'Tu negocio cuenta con acceso activo sin fecha de vencimiento.'
    : `Vigencia actual hasta el ${formatShortDate(tenant.expiresAt)}.`;

  const toneClasses = !evaluation.usable
    ? {
        border: 'border-[#FCA5A5]',
        bg: 'bg-[#FEF2F2]',
        iconBg: 'bg-[#FEE2E2] text-[#B91C1C]',
        label: 'text-[#B91C1C]',
        bar: 'bg-[#B91C1C]',
      }
    : isExpiringSoon
    ? {
        border: 'border-[#FCD34D]',
        bg: 'bg-[#FFFBEB]',
        iconBg: 'bg-[#FEF3C7] text-[#B45309]',
        label: 'text-[#B45309]',
        bar: 'bg-[#D97706]',
      }
    : {
        border: 'border-[#E4E7EC]',
        bg: 'bg-white',
        iconBg: 'bg-[#F0FDFA] text-[#0F766E]',
        label: 'text-[#15803D]',
        bar: 'bg-[#0F766E]',
      };

  const copyKey = () => {
    navigator.clipboard?.writeText(tenant.licenseKey).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    });
  };

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      {/* Main status card */}
      <div className={`rounded-2xl border ${toneClasses.border} ${toneClasses.bg} p-6 sm:p-8`}>
        <div className="flex flex-col sm:flex-row sm:items-center gap-4">
          <div className={`flex h-12 w-12 items-center justify-center rounded-xl shrink-0 ${toneClasses.iconBg}`}>
            {isSuspended ? (
              <Lock className="h-6 w-6" />
            ) : isExpired ? (
              <ShieldAlert className="h-6 w-6" />
            ) : (
              <ShieldCheck className="h-6 w-6" />
            )}
          </div>
          <div className="min-w-0">
            <p className={`text-xs font-semibold uppercase tracking-wider ${toneClasses.label}`}>
              Estado de tu licencia
            </p>
            <h2 className="mt-0.5 text-2xl font-bold tracking-tight text-[#111827] font-display">
              {statusHeadline}
            </h2>
            <p className="mt-1 text-sm text-[#475467]">{statusSubtext}</p>
          </div>
        </div>

        {/* Time remaining progress bar */}
        {!isSuspended && (
          <div className="mt-6 space-y-2">
            <div className="flex items-center justify-between text-xs text-[#475467]">
              <span>Tiempo disponible</span>
              <span className="font-mono font-semibold text-[#111827]">
                {isLifetime ? 'Ilimitado' : evaluation.usable ? `${evaluation.daysLeft ?? 0} d` : '0 d'}
              </span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#E4E7EC]">
              <div
                className={`h-full rounded-full transition-all ${toneClasses.bar}`}
                style={{ width: `${progressPercent}%` }}
              />
            </div>
          </div>
        )}
      </div>

      {/* Read-only license details */}
      <div className="rounded-xl border border-[#E4E7EC] bg-white divide-y divide-[#E4E7EC]">
        <div className="flex items-center justify-between gap-4 px-5 py-3.5 text-sm">
          <span className="text-[#667085]">Negocio</span>
          <span className="font-semibold text-[#111827] text-right">{tenant.businessName}</span>
        </div>
        <div className="flex items-center justify-between gap-4 px-5 py-3.5 text-sm">
          <span className="inline-flex items-center gap-1.5 text-[#667085]">
            <CalendarClock className="h-4 w-4" />
            Plan y vencimiento
          </span>
          <span className="font-medium text-[#111827] text-right">
            {planLabel} · {isLifetime ? 'Sin vencimiento' : formatShortDate(tenant.expiresAt)}
          </span>
        </div>
        <div className="flex items-center justify-between gap-4 px-5 py-3.5 text-sm">
          <span className="inline-flex items-center gap-1.5 text-[#667085]">
            <Users className="h-4 w-4" />
            Usuarios activos
          </span>
          <span className="font-mono font-semibold tabular-nums text-[#111827]">
            {memberCount} / {tenant.maxUsers}
          </span>
        </div>
        <div className="flex items-center justify-between gap-4 px-5 py-3.5 text-sm">
          <span className="inline-flex items-center gap-1.5 text-[#667085]">
            <KeyRound className="h-4 w-4" />
            Clave de licencia
          </span>
          <button
            type="button"
            onClick={copyKey}
            className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-[#111827] hover:text-[#0F766E]"
            title="Copiar clave"
          >
            <span>{tenant.licenseKey}</span>
            {copied ? (
              <Check className="h-3.5 w-3.5 text-[#15803D]" />
            ) : (
              <Copy className="h-3.5 w-3.5 text-[#98A2B3]" />
            )}
          </button>
        </div>
      </div>

      <p className="text-center text-xs text-[#667085]">
        Para renovar tu vigencia o solicitar cambios en tu licencia, comparte tu clave con tu
        administrador.
      </p>
    </div>
  );
};
