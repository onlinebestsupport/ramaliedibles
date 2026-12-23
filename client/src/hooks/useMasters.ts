import { useAuth } from '@/_core/hooks/useAuth';
import { trpc } from '@/lib/trpc';
import { can,type Module } from '@shared/erp';
export function useCan(){const {user}=useAuth();return (module:Module,mode:'read'|'write'='read')=>can(user?.role??'user',module,mode);}
export function useProducts(){return trpc.products.list.useQuery();}
export function useGodowns(){return trpc.godowns.list.useQuery();}
export function useCompany(){return trpc.settings.get.useQuery();}
export function useCustomerOptions(){return trpc.customers.options.useQuery();}
export function useSupplierOptions(){return trpc.suppliers.options.useQuery();}
export function usePriceLists(){return trpc.priceLists.list.useQuery();}
