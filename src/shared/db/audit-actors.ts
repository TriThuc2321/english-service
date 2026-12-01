import type { ObjectLiteral, SelectQueryBuilder } from 'typeorm';

const ACTOR_FIELDS = ['id', 'email', 'firstName', 'lastName', 'avatar'];

export function withAuditActors<T extends ObjectLiteral>(
  qb: SelectQueryBuilder<T>,
  alias: string,
) {
  return qb
    .leftJoin(`${alias}.auditMetadata.createdBy`, `${alias}_creator`)
    .leftJoin(`${alias}.auditMetadata.updatedBy`, `${alias}_updater`)
    .addSelect([
      `${alias}.auditMetadata.createdAt`,
      `${alias}.auditMetadata.createdById`,
      `${alias}.auditMetadata.updatedAt`,
      `${alias}.auditMetadata.updatedById`,
      ...ACTOR_FIELDS.flatMap((f) => [
        `${alias}_creator.${f}`,
        `${alias}_updater.${f}`,
      ]),
    ]);
}

export const auditCreate = (actorId: string) => ({ createdById: actorId });

export const auditUpdate = (actorId: string) => ({
  updatedAt: new Date(),
  updatedById: actorId,
});
