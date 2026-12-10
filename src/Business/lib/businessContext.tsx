import React from 'react';
import {
  SharedBizContextValue,
  useSharedBiz,
} from '@/src/store/SharedBizContext';

export type {
  AuditLogRecord,
  BizOrg,
  BizUser,
  BrandRecord,
  CashSessionRecord,
  DepartmentRecord,
  ExpenseApprovalRecord,
  FinancialPeriodRecord,
  InvitationRecord,
  LeaveRequestRecord,
  PriceListRecord,
  PurchaseReturnRecord,
  QuotationRecord,
  RoleDefinitionRecord,
  ServiceOrderRecord,
  StockCountRecord,
  SupplierGroupRecord,
  WidgetState,
} from '@/src/store/SharedBizContext';

export function BusinessProvider({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}

export function useBusiness(): SharedBizContextValue {
  return useSharedBiz();
}
