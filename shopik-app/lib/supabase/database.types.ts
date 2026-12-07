import type { Theme } from '../theme';
import type { Product } from '../products';
import type { Category } from '../categories';
import type { Expense, ExpenseMonth } from '../expenses';
import type { Tag, TaggedProduct } from '../tags';
import type { ProductAuthor } from '../identity';
// Keep in sync with the versioned SQL migrations.
type Profile = { id: string; display_name: string; avatar_url: string; theme: Theme; created_at: string };
type Workspace = {
  id: string;
  name: string;
  owner_id: string;
  is_personal: boolean;
  created_at: string;
};
type Membership = {
  workspace_id: string;
  user_id: string;
  role: 'owner' | 'member';
  created_at: string;
};

export type Database = {
  public: {
    Tables: {
      tags: { Row: Tag; Insert: Pick<Tag, 'workspace_id' | 'name' | 'color'>; Update: never; Relationships: [] };
      product_tags: { Row: { workspace_id: string; product_id: string; tag_id: string }; Insert: { workspace_id: string; product_id: string; tag_id: string }; Update: never; Relationships: [] };
      expenses: { Row: Expense; Insert: never; Update: never; Relationships: [] };
      categories: {
        Row: Category;
        Insert: Pick<Category, 'workspace_id' | 'name' | 'color' | 'icon'>;
        Update: Partial<Pick<Category, 'name' | 'color' | 'icon'>>;
        Relationships: [];
      };
      products: {
        Row: Product;
        Insert: Pick<Product, 'workspace_id' | 'name' | 'price' | 'category_id'> & Partial<Pick<Product, 'description' | 'product_url'>>;
        Update: Partial<Pick<Product, 'name' | 'description' | 'product_url' | 'price' | 'status' | 'category_id'>>;
        Relationships: [];
      };
      profiles: { Row: Profile; Insert: Profile; Update: Partial<Pick<Profile, 'display_name' | 'theme'>>; Relationships: [] };
      workspaces: { Row: Workspace; Insert: Workspace; Update: Partial<Pick<Workspace, 'name'>>; Relationships: [] };
      workspace_members: { Row: Membership; Insert: Membership; Update: Partial<Pick<Membership, 'role'>>; Relationships: [] };
    };
    Views: { [_ in never]: never };
    Functions: {
      shopik_health: { Args: Record<string, never>; Returns: boolean };
      create_workspace_invite: { Args: {p_workspace_id:string;p_operation_id:string;p_token_hash:string}; Returns:import('../invites').InviteCreateResult };
      list_workspace_invites: { Args:{p_workspace_id:string};Returns:import('../invites').InviteListResult };
      revoke_workspace_invite: { Args:{p_invite_id:string};Returns:{status:'ok';invite:import('../invites').InviteSummary}|{status:'invalid'|'limited'} };
      preview_workspace_invite: { Args:{p_token:string};Returns:import('../invites').InviteView };
      accept_workspace_invite: { Args:{p_token:string};Returns:import('../invites').InviteView };

      complete_products: { Args: { p_workspace_id: string; p_operation_id: string; p_items: { id: string; amount: number; updated_at: string }[] }; Returns: import('../domain/list-model').MutationData };
      correct_expense_price: { Args: { p_workspace_id: string; p_expense_id: string; p_operation_id: string; p_amount: number; p_expected_amount: number }; Returns: number };
      workspace_people: { Args: { p_workspace_id: string }; Returns: import('../members').WorkspacePerson[] };
      remove_workspace_member: { Args: { p_workspace_id: string; p_user_id: string; p_joined_at: string }; Returns: undefined };

      apply_operation: { Args: { p_workspace_id: string; p_operation_id: string; p_kind: string; p_payload: Record<string, unknown> }; Returns: import('../domain/list-model').MutationData };
      list_snapshot: { Args: { p_workspace_id: string; p_kind: string; p_category_id: string | null; p_month: string | null; p_tag_ids: string[] }; Returns: import('../domain/list-model').ListData };
      product_authors_for_ids: { Args: { p_workspace_id: string; p_ids: string[] }; Returns: ProductAuthor[] };
      workspace_product_authors: { Args: { p_workspace_id: string }; Returns: ProductAuthor[] };
      save_product_tags: { Args: { p_workspace_id: string; p_product_id: string | null; p_name: string; p_description: string; p_price: number; p_category_id: string; p_tag_ids: string[] }; Returns: string };
      filtered_products: { Args: { p_workspace_id: string; p_category_id: string; p_tag_ids: string[] }; Returns: TaggedProduct[] };
      expense_month_tags: { Args: { p_workspace_id: string; p_month: string; p_tag_ids: string[] }; Returns: ExpenseMonth };
      expense_month: { Args: { p_workspace_id: string; p_month: string }; Returns: ExpenseMonth };
      expense_year: { Args: { p_workspace_id: string; p_year: number; p_tag_ids: string[] }; Returns: import('../expenses').ExpenseYearMonth[] };
      ensure_personal_workspace: {
        Args: Record<string, never>;
        Returns: { workspace_id: string; workspace_name: string; member_role: 'owner' | 'member' }[];
      };
      is_workspace_member: { Args: { target_workspace_id: string }; Returns: boolean };
    };
    Enums: { [_ in never]: never };
    CompositeTypes: { [_ in never]: never };
  };
};
