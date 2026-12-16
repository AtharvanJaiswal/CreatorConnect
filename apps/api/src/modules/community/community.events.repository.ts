import {
  CommunityEventStatus,
  EventRsvpStatus,
  type Prisma,
  type PrismaClient,
} from '@creatorconnect/database';
import {
  decodeCommunityEventCursor,
  encodeCommunityEventCursor,
  type UpdateCommunityEventInput,
} from '@creatorconnect/contracts';
import { generateUuidV7 } from '@creatorconnect/utils';
import {
  BadRequestError,
  CommunityEventCancelledError,
  CommunityEventCapacityExceededError,
  CommunityEventForbiddenError,
  CommunityEventNotFoundError,
  CommunityMembershipRequiredError,
  InvalidCommunityCursorError,
} from '../../errors/app-error.js';
import { AUTHOR_USER_SELECT, mapCommunityEventItem } from './community.mappers.js';
import { normalizeCityName } from './community.policy.js';

export interface ListEventsOptions {
  communityId?: string | undefined;
  city?: string | undefined;
  cursor?: string | undefined;
  limit?: number | undefined;
  includeTotal?: boolean | undefined;
  currentUserId?: string | undefined;
  excludePrivateNonMemberForUserId?: string | undefined;
}

export class CommunityEventsRepository {
  constructor(private readonly prisma: PrismaClient) {}

  private eventInclude(currentUserId?: string) {
    return {
      organizer: { select: AUTHOR_USER_SELECT },
      ...(currentUserId
        ? {
            rsvps: {
              where: { userId: currentUserId, status: EventRsvpStatus.CONFIRMED },
              select: { id: true },
            },
          }
        : {}),
    } as const;
  }

  public async findEventRaw(id: string) {
    return await this.prisma.communityEvent.findUnique({
      where: { id },
      include: {
        community: {
          select: {
            id: true,
            visibility: true,
            joinPolicy: true,
            status: true,
            isDiscoverable: true,
          },
        },
      },
    });
  }

  public async listEvents(options: ListEventsOptions) {
    const limit = Math.max(1, Math.min(options.limit ?? 20, 50));

    const andFilters: Prisma.CommunityEventWhereInput[] = [
      { status: { in: [CommunityEventStatus.UPCOMING, CommunityEventStatus.ONGOING] } },
    ];

    if (options.communityId) {
      andFilters.push({ communityId: options.communityId });
    } else if (options.city?.trim()) {
      const { displayCity } = normalizeCityName(options.city);
      andFilters.push({ city: { equals: displayCity, mode: 'insensitive' } });
    }

    if (!options.communityId) {
      if (options.excludePrivateNonMemberForUserId) {
        andFilters.push({
          OR: [
            { communityId: null },
            { community: { visibility: 'PUBLIC', status: 'ACTIVE' } },
            {
              community: {
                visibility: 'PRIVATE',
                status: 'ACTIVE',
                memberships: {
                  some: {
                    userId: options.excludePrivateNonMemberForUserId,
                    status: 'ACTIVE',
                  },
                },
              },
            },
          ],
        });
      } else {
        andFilters.push({
          OR: [{ communityId: null }, { community: { visibility: 'PUBLIC', status: 'ACTIVE' } }],
        });
      }
    }

    if (options.cursor) {
      const decoded = decodeCommunityEventCursor(options.cursor);
      if (!decoded) {
        throw new InvalidCommunityCursorError();
      }
      andFilters.push({
        OR: [
          { eventDate: { gt: decoded.eventDate } },
          { eventDate: decoded.eventDate, id: { gt: decoded.id } },
        ],
      });
    }

    const where: Prisma.CommunityEventWhereInput = { AND: andFilters };

    const events = await this.prisma.communityEvent.findMany({
      where,
      take: limit + 1,
      orderBy: [{ eventDate: 'asc' }, { id: 'asc' }],
      include: this.eventInclude(options.currentUserId),
    });

    const hasMore = events.length > limit;
    const sliced = hasMore ? events.slice(0, limit) : events;
    const last = sliced[sliced.length - 1];
    const nextCursor =
      hasMore && last
        ? encodeCommunityEventCursor({ eventDate: last.eventDate, id: last.id })
        : null;
    const total = options.includeTotal ? await this.prisma.communityEvent.count({ where }) : null;

    return {
      items: sliced.map(mapCommunityEventItem),
      nextCursor,
      hasMore,
      total,
    };
  }

  public async getEventById(id: string, currentUserId?: string) {
    const event = await this.prisma.communityEvent.findUnique({
      where: { id },
      include: this.eventInclude(currentUserId),
    });

    if (!event) {
      throw new CommunityEventNotFoundError();
    }

    return mapCommunityEventItem(event);
  }

  public async createEvent(data: {
    communityId: string | null;
    organizerId: string;
    title: string;
    description: string;
    city: string;
    venue: string;
    timezone: string;
    eventDate: Date;
    endDate?: Date | null | undefined;
    capacity?: number | null | undefined;
    isOfficial?: boolean | undefined;
  }) {
    if (data.endDate && data.endDate.getTime() <= data.eventDate.getTime()) {
      throw new BadRequestError('Event endDate must be strictly after eventDate.');
    }

    const id = generateUuidV7();

    return await this.prisma.$transaction(async (tx) => {
      const event = await tx.communityEvent.create({
        data: {
          id,
          communityId: data.communityId,
          organizerId: data.organizerId,
          title: data.title.trim(),
          description: data.description.trim(),
          city: data.city,
          venue: data.venue.trim(),
          timezone: data.timezone,
          eventDate: data.eventDate,
          endDate: data.endDate ?? null,
          capacity: data.capacity ?? null,
          isOfficial: data.isOfficial ?? false,
        },
        include: { organizer: { select: AUTHOR_USER_SELECT } },
      });

      await tx.outboxEvent.create({
        data: {
          id: generateUuidV7(),
          eventType: 'community.event.created.v1',
          aggregateType: 'CommunityEvent',
          aggregateId: event.id,
          payload: {
            eventId: event.id,
            communityId: data.communityId,
            organizerId: event.organizerId,
            title: event.title,
            city: event.city,
            eventDate: event.eventDate.toISOString(),
          },
          status: 'PENDING',
        },
      });

      return mapCommunityEventItem(event);
    });
  }

  public async updateEvent(
    eventId: string,
    actorId: string,
    input: UpdateCommunityEventInput,
    canModerate: boolean,
  ) {
    return await this.prisma.$transaction(async (tx) => {
      const existing = await tx.communityEvent.findUnique({ where: { id: eventId } });
      if (!existing) {
        throw new CommunityEventNotFoundError();
      }
      if (existing.organizerId !== actorId && !canModerate) {
        throw new CommunityEventForbiddenError();
      }
      if (existing.status === CommunityEventStatus.CANCELLED) {
        throw new CommunityEventCancelledError('Cancelled events cannot be edited.');
      }

      const nextStart = input.eventDate ? new Date(input.eventDate) : existing.eventDate;
      const nextEnd =
        input.endDate !== undefined
          ? input.endDate
            ? new Date(input.endDate)
            : null
          : existing.endDate;
      if (nextEnd && nextEnd.getTime() <= nextStart.getTime()) {
        throw new BadRequestError('Event endDate must be strictly after eventDate.');
      }
      if (
        input.capacity !== undefined &&
        input.capacity !== null &&
        input.capacity < existing.rsvpCount
      ) {
        throw new BadRequestError(
          `Event capacity cannot be reduced below current confirmed RSVPs (${existing.rsvpCount}).`,
        );
      }

      const updated = await tx.communityEvent.update({
        where: { id: eventId },
        data: {
          ...(input.title !== undefined ? { title: input.title.trim() } : {}),
          ...(input.description !== undefined ? { description: input.description.trim() } : {}),
          ...(input.venue !== undefined ? { venue: input.venue.trim() } : {}),
          ...(input.timezone !== undefined ? { timezone: input.timezone } : {}),
          ...(input.eventDate !== undefined ? { eventDate: nextStart } : {}),
          ...(input.endDate !== undefined ? { endDate: nextEnd } : {}),
          ...(input.capacity !== undefined ? { capacity: input.capacity } : {}),
        },
        include: this.eventInclude(actorId),
      });

      await tx.auditLog.create({
        data: {
          id: generateUuidV7(),
          userId: actorId,
          action: 'COMMUNITY_EVENT_UPDATED',
          entity: 'CommunityEvent',
          entityId: eventId,
          metadata: { changes: Object.keys(input) },
        },
      });

      return mapCommunityEventItem(updated);
    });
  }

  public async cancelEvent(eventId: string, actorId: string, reason: string, canModerate: boolean) {
    return await this.prisma.$transaction(async (tx) => {
      const existing = await tx.communityEvent.findUnique({ where: { id: eventId } });
      if (!existing) {
        throw new CommunityEventNotFoundError();
      }
      if (existing.organizerId !== actorId && !canModerate) {
        throw new CommunityEventForbiddenError();
      }
      if (existing.status === CommunityEventStatus.CANCELLED) {
        return mapCommunityEventItem(
          await tx.communityEvent.findUniqueOrThrow({
            where: { id: eventId },
            include: this.eventInclude(actorId),
          }),
        );
      }

      const now = new Date();
      const updated = await tx.communityEvent.update({
        where: { id: eventId },
        data: {
          status: CommunityEventStatus.CANCELLED,
          cancellationReason: reason.trim(),
          cancelledAt: now,
        },
        include: this.eventInclude(actorId),
      });

      await tx.auditLog.create({
        data: {
          id: generateUuidV7(),
          userId: actorId,
          action: 'COMMUNITY_EVENT_CANCELLED',
          entity: 'CommunityEvent',
          entityId: eventId,
          metadata: { communityId: existing.communityId, reason: reason.trim() },
        },
      });

      return mapCommunityEventItem(updated);
    });
  }

  /**
   * Row-locked atomic RSVP confirmation/cancellation guaranteeing zero overbooking under concurrency.
   */
  public async rsvpEvent(
    eventId: string,
    userId: string,
    targetStatus: EventRsvpStatus = EventRsvpStatus.CONFIRMED,
    options: { isPlatformAdmin?: boolean } = {},
  ) {
    return await this.prisma.$transaction(async (tx) => {
      const lockedRows = await tx.$queryRaw<
        Array<{
          id: string;
          community_id: string | null;
          organizer_id: string;
          capacity: number | null;
          rsvp_count: number;
          status: CommunityEventStatus;
        }>
      >`
        SELECT id, community_id, organizer_id, capacity, rsvp_count, status
        FROM community_events
        WHERE id = ${eventId}::uuid
        FOR UPDATE
      `;

      const event = lockedRows[0];
      if (!event) {
        throw new CommunityEventNotFoundError();
      }

      if (
        event.status !== CommunityEventStatus.UPCOMING &&
        event.status !== CommunityEventStatus.ONGOING
      ) {
        throw new CommunityEventCancelledError(
          `RSVPs are closed because this event is ${event.status}.`,
        );
      }

      if (event.community_id && !options.isPlatformAdmin) {
        const membership = await tx.communityMembership.findUnique({
          where: {
            communityId_userId: { communityId: event.community_id, userId },
          },
          select: { status: true },
        });
        if (!membership || membership.status !== 'ACTIVE') {
          throw new CommunityMembershipRequiredError(
            'Active community membership is required to RSVP for community events.',
          );
        }
      }

      const existingRsvp = await tx.communityEventRsvp.findUnique({
        where: { eventId_userId: { eventId, userId } },
      });

      if (targetStatus === EventRsvpStatus.CONFIRMED) {
        if (existingRsvp && existingRsvp.status === EventRsvpStatus.CONFIRMED) {
          return {
            eventId,
            userId,
            status: EventRsvpStatus.CONFIRMED,
            rsvpCount: event.rsvp_count,
          };
        }

        const updatedRows = await tx.$queryRaw<Array<{ rsvp_count: number }>>`
          UPDATE community_events
          SET rsvp_count = rsvp_count + 1, updated_at = NOW()
          WHERE id = ${eventId}::uuid
            AND (capacity IS NULL OR rsvp_count < capacity)
          RETURNING rsvp_count
        `;

        if (updatedRows.length === 0) {
          throw new CommunityEventCapacityExceededError();
        }

        if (existingRsvp) {
          await tx.communityEventRsvp.update({
            where: { id: existingRsvp.id },
            data: { status: EventRsvpStatus.CONFIRMED },
          });
        } else {
          await tx.communityEventRsvp.create({
            data: {
              id: generateUuidV7(),
              eventId,
              userId,
              status: EventRsvpStatus.CONFIRMED,
            },
          });
        }

        const rsvpCount = updatedRows[0]!.rsvp_count;

        await tx.outboxEvent.create({
          data: {
            id: generateUuidV7(),
            eventType: 'community.event.rsvp_changed.v1',
            aggregateType: 'CommunityEvent',
            aggregateId: eventId,
            payload: {
              eventId,
              communityId: event.community_id,
              organizerId: event.organizer_id,
              userId,
              status: 'CONFIRMED',
              rsvpCount,
            },
            status: 'PENDING',
          },
        });

        return {
          eventId,
          userId,
          status: EventRsvpStatus.CONFIRMED,
          rsvpCount,
        };
      } else {
        if (!existingRsvp || existingRsvp.status === EventRsvpStatus.CANCELLED) {
          return {
            eventId,
            userId,
            status: EventRsvpStatus.CANCELLED,
            rsvpCount: event.rsvp_count,
          };
        }

        await tx.communityEventRsvp.update({
          where: { id: existingRsvp.id },
          data: { status: EventRsvpStatus.CANCELLED },
        });

        const updatedRows = await tx.$queryRaw<Array<{ rsvp_count: number }>>`
          UPDATE community_events
          SET rsvp_count = GREATEST(0, rsvp_count - 1), updated_at = NOW()
          WHERE id = ${eventId}::uuid
          RETURNING rsvp_count
        `;

        const rsvpCount = Math.max(0, updatedRows[0]?.rsvp_count ?? 0);

        await tx.outboxEvent.create({
          data: {
            id: generateUuidV7(),
            eventType: 'community.event.rsvp_changed.v1',
            aggregateType: 'CommunityEvent',
            aggregateId: eventId,
            payload: {
              eventId,
              communityId: event.community_id,
              organizerId: event.organizer_id,
              userId,
              status: 'CANCELLED',
              rsvpCount,
            },
            status: 'PENDING',
          },
        });

        return {
          eventId,
          userId,
          status: EventRsvpStatus.CANCELLED,
          rsvpCount,
        };
      }
    });
  }
}
