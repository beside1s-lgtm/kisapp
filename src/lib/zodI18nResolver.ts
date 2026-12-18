import type { FieldValues, Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import type { z } from 'zod';

/**
 * zod 스키마 메시지를 번역 키('zod.'로 시작)로 두고, 검증 결과의 오류 메시지를
 * 현재 언어로 바꿔 주는 react-hook-form resolver.
 * 스키마는 모듈 범위에 그대로 두고 화면(FormMessage, 인라인 오류, 토스트) 쪽은 고치지 않아도 된다.
 */
type TranslateFn = (key: string) => string;

function translateErrorMessages(node: unknown, translate: TranslateFn, seen: WeakSet<object>): void {
  if (!node || typeof node !== 'object' || seen.has(node)) return;
  seen.add(node);
  const record = node as Record<string, unknown>;
  for (const key of Object.keys(record)) {
    if (key === 'ref') continue; // DOM 요소는 건드리지 않음
    const value = record[key];
    if (key === 'message' && typeof value === 'string' && value.startsWith('zod.')) {
      record[key] = translate(value);
    } else if (value && typeof value === 'object') {
      translateErrorMessages(value, translate, seen);
    }
  }
}

export function localizedZodResolver<TFieldValues extends FieldValues>(
  schema: z.ZodSchema<TFieldValues, any, any>,
  translate: TranslateFn,
): Resolver<z.infer<typeof schema>> {
  const base = zodResolver(schema);
  return async (values, context, options) => {
    const result = await base(values, context, options);
    translateErrorMessages(result.errors, translate, new WeakSet());
    return result;
  };
}
