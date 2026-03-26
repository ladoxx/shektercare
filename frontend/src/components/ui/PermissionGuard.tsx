'use client';

import React from 'react';
import { usePermission } from '@/hooks/usePermission';
import { PermissionKey } from '@/types';

interface PermissionGuardProps {
  permission: PermissionKey;
  children: React.ReactNode;
  fallback?: React.ReactNode;
  /** If true, renders children but disabled with tooltip. If false (default), hides entirely */
  disabledInstead?: boolean;
  tooltip?: string;
}

export default function PermissionGuard({
  permission,
  children,
  fallback = null,
  disabledInstead = false,
  tooltip,
}: PermissionGuardProps) {
  const allowed = usePermission(permission);

  if (allowed) return <>{children}</>;

  if (disabledInstead) {
    return (
      <span title={tooltip || '권한이 없습니다'} className="cursor-not-allowed opacity-40 select-none">
        <span className="pointer-events-none">{children}</span>
      </span>
    );
  }

  return <>{fallback}</>;
}
