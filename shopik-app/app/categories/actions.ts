'use server';
import { categoryAppearance, categoryName, type CategoryAppearance } from '@/lib/categories';
import { isWorkspaceId } from '@/lib/products';
import { operation } from '@/lib/operations';
import type { MutationResult } from '@/lib/list-model';

// Postgres retains nonempty-category and unique-name checks.
export async function saveCategory(workspaceId: string, id: string | null, input: string, operationId: string, appearance?: CategoryAppearance): Promise<MutationResult> {
  const name = categoryName(input);
  if (!name || (id !== null && !isWorkspaceId(id))) return { ok: false, error: 'Вкажіть назву категорії від 1 до 120 символів.' };
  const visual = categoryAppearance(appearance);
  if (appearance !== undefined && !visual) return { ok: false, error: 'Виберіть коректний колір та іконку категорії.' };
  return operation(workspaceId, operationId, 'save_category', { id, name, ...visual });
}
export async function deleteCategory(workspaceId: string, id: string, operationId: string): Promise<MutationResult> {
  if (!isWorkspaceId(id)) return { ok: false, error: 'Некоректна категорія.' };
  const result = await operation(workspaceId, operationId, 'delete_category', { id });
  return result;
}
