import UserManagement from '../master-admin/user-management/UserManagement';
import PurchasingUserPrivilege from './PurchasingUserPrivilege';
import { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import PurchasingLayout from './layout/PurchasingLayout';
import usePurchasingPermissions from './usePurchasingPermissions';

export default function PurchasingUserManagement() {
  const { user } = useAuth();
  const [tab, setTab] = useState('users');
  const { canView } = usePurchasingPermissions('user_privilege');
  const isAdmin = canView && /admin/i.test(`${user?.jabatan || ''} ${user?.role || ''}`);
  return <PurchasingLayout><div><div className="mb-5 flex gap-2 border-b border-slate-200"><button onClick={() => setTab('users')} className={`px-4 py-2 text-sm font-semibold ${tab === 'users' ? 'border-b-2 border-teal-600 text-teal-700' : 'text-slate-500'}`}>Users Purchasing</button>{isAdmin && <button onClick={() => setTab('privilege')} className={`px-4 py-2 text-sm font-semibold ${tab === 'privilege' ? 'border-b-2 border-teal-600 text-teal-700' : 'text-slate-500'}`}>User Privilege</button>}</div>{tab === 'privilege' && isAdmin ? <PurchasingUserPrivilege /> : <UserManagement purchasingOnly noLayout />}</div></PurchasingLayout>;
}
