import { BadRequestException, PipeTransform } from '@nestjs/common';
import { ZodSchema } from 'zod';

export class ZodValidationPipe<T> implements PipeTransform<unknown, T> {
    constructor(private readonly schema: ZodSchema<T>) {}

    transform(value: unknown): T {
        const parsed = this.schema.safeParse(value);
        if (!parsed.success) {
            const fieldErrors: Record<string, string> = {};
            for (const issue of parsed.error.issues) {
                const key = issue.path.join('.') || '_form';
                if (!fieldErrors[key]) {
                    fieldErrors[key] = issue.message;
                }
            }
            throw new BadRequestException({
                message: 'Data masukan tidak valid.',
                errors: fieldErrors,
            });
        }
        return parsed.data;
    }
}
