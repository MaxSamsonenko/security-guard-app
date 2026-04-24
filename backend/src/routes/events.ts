import { Router } from "express";
import Database from "better-sqlite3";
import { z } from "zod";

import {
  createAuditLog,
  createEvent,
  createGuest,
  deleteEvent,
  getEventById,
  getGuestForEvent,
  guestExistsForEvent,
  importGuests,
  listEvents,
  updateEvent,
  updateGuestArrival,
} from "../db/store.js";
import { AuthenticatedRequest, requireAuth, requireRole } from "../middleware/auth.js";
import { broadcastCollectionsInvalidated } from "../realtime/socketHub.js";

const createEventSchema = z.object({
  name: z.string().trim().min(1),
  startsAt: z.coerce.date(),
});

const createGuestSchema = z.object({
  firstName: z.string().trim().min(1),
  lastName: z.string().trim().min(1),
  department: z.string().trim().optional(),
  roleTitle: z.string().trim().optional(),
  mobileNumber: z.string().trim().optional(),
});

const updateEventSchema = z.object({
  name: z.string().trim().min(1),
  startsAt: z.coerce.date(),
});

const importGuestsSchema = z.object({
  guests: z
    .array(
      z.object({
        firstName: z.string().trim().min(1),
        lastName: z.string().trim().min(1),
        department: z.string().trim().optional(),
        roleTitle: z.string().trim().optional(),
        mobileNumber: z.string().trim().optional(),
      })
    )
    .min(1),
});

const updateArrivalSchema = z.object({
  arrived: z.boolean(),
});

export const eventsRouter = Router();

eventsRouter.use(requireAuth);

const getRouteParam = (value: string | string[]) =>
  Array.isArray(value) ? value[0] : value;

const isUniqueConstraintError = (error: unknown) =>
  error instanceof Database.SqliteError && error.code === "SQLITE_CONSTRAINT_UNIQUE";

eventsRouter.get("/", async (_request, response) => {
  response.json({ events: listEvents() });
});

eventsRouter.post("/", requireRole("ADMIN"), async (request, response) => {
  const authRequest = request as AuthenticatedRequest;
  const parsed = createEventSchema.safeParse(request.body);

  if (!parsed.success) {
    response.status(400).json({ message: "Event name and startsAt are required." });
    return;
  }

  const event = createEvent({
    name: parsed.data.name.trim(),
    startsAt: parsed.data.startsAt.toISOString(),
    createdById: authRequest.user.id,
  });

  createAuditLog({
    actorUserId: authRequest.user.id,
    action: "EVENT_CREATED",
    entityType: "EVENT",
    entityId: event.id,
    summary: `${authRequest.user.username} created event ${event.name}.`,
    metadata: {
      eventId: event.id,
      eventName: event.name,
      startsAt: event.startsAt,
    },
  });

  broadcastCollectionsInvalidated({
    collections: ["events"],
    reason: "event.created",
    entityId: event.id,
    eventId: event.id,
  });

  response.status(201).json({ event });
});

eventsRouter.patch("/:eventId", requireRole("ADMIN"), async (request, response) => {
  const authRequest = request as AuthenticatedRequest;
  const eventId = getRouteParam(request.params.eventId);
  const parsed = updateEventSchema.safeParse(request.body);

  if (!parsed.success) {
    response.status(400).json({ message: "Event name and startsAt are required." });
    return;
  }

  const existingEvent = getEventById(eventId);

  if (!existingEvent) {
    response.status(404).json({ message: "Event not found." });
    return;
  }

  const event = updateEvent({
    eventId,
    name: parsed.data.name.trim(),
    startsAt: parsed.data.startsAt.toISOString(),
  });

  if (!event) {
    response.status(404).json({ message: "Event not found." });
    return;
  }

  createAuditLog({
    actorUserId: authRequest.user.id,
    action: "EVENT_UPDATED",
    entityType: "EVENT",
    entityId: event.id,
    summary: `${authRequest.user.username} updated event ${event.name}.`,
    metadata: {
      eventId: event.id,
      previousName: existingEvent.name,
      previousStartsAt: existingEvent.startsAt,
      nextName: event.name,
      nextStartsAt: event.startsAt,
    },
  });

  broadcastCollectionsInvalidated({
    collections: ["events"],
    reason: "event.updated",
    entityId: event.id,
    eventId: event.id,
  });

  response.json({ event });
});

eventsRouter.delete("/:eventId", requireRole("ADMIN"), async (request, response) => {
  const authRequest = request as AuthenticatedRequest;
  const eventId = getRouteParam(request.params.eventId);
  const event = getEventById(eventId);

  if (!event) {
    response.status(404).json({ message: "Event not found." });
    return;
  }

  deleteEvent(eventId);

  createAuditLog({
    actorUserId: authRequest.user.id,
    action: "EVENT_DELETED",
    entityType: "EVENT",
    entityId: eventId,
    summary: `${authRequest.user.username} deleted event ${event.name}.`,
    metadata: {
      eventId,
      eventName: event.name,
      deletedGuestCount: event.guests.length,
    },
  });

  broadcastCollectionsInvalidated({
    collections: ["events"],
    reason: "event.deleted",
    entityId: eventId,
    eventId,
  });

  response.status(204).send();
});

eventsRouter.post(
  "/:eventId/guests",
  requireRole("ADMIN", "GUARD"),
  async (request, response) => {
    const authRequest = request as AuthenticatedRequest;
    const eventId = getRouteParam(request.params.eventId);
    const parsed = createGuestSchema.safeParse(request.body);

    if (!parsed.success) {
      response.status(400).json({ message: "Guest first name and last name are required." });
      return;
    }

    const event = getEventById(eventId);

    if (!event) {
      response.status(404).json({ message: "Event not found." });
      return;
    }

    const fullName = `${parsed.data.firstName.trim()} ${parsed.data.lastName.trim()}`.trim();
    const duplicate = guestExistsForEvent(event.id, fullName);

    if (duplicate) {
      response.status(409).json({ message: "That guest is already on the list." });
      return;
    }

    try {
      const guest = createGuest({
        eventId: event.id,
        firstName: parsed.data.firstName.trim(),
        lastName: parsed.data.lastName.trim(),
        department: parsed.data.department?.trim() || "",
        roleTitle: parsed.data.roleTitle?.trim() || "",
        mobileNumber: parsed.data.mobileNumber?.trim() || null,
      });

      createAuditLog({
        actorUserId: authRequest.user.id,
        action: "GUEST_ADDED",
        entityType: "GUEST",
        entityId: guest.id,
        summary: `${authRequest.user.username} added guest ${guest.fullName} to event ${event.name}.`,
        metadata: {
          eventId: event.id,
          eventName: event.name,
          guestId: guest.id,
          guestName: guest.fullName,
          guestUid: guest.uid,
        },
      });

      broadcastCollectionsInvalidated({
        collections: ["events"],
        reason: "guest.added",
        entityId: guest.id,
        eventId: event.id,
        guestId: guest.id,
      });

      response.status(201).json({ guest });
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        response.status(409).json({ message: "That guest is already on the list." });
        return;
      }

      throw error;
    }
  }
);

eventsRouter.post(
  "/:eventId/guests/import",
  requireRole("ADMIN"),
  async (request, response) => {
    const authRequest = request as AuthenticatedRequest;
    const eventId = getRouteParam(request.params.eventId);
    const parsed = importGuestsSchema.safeParse(request.body);

    if (!parsed.success) {
      response.status(400).json({ message: "Guest import rows are required." });
      return;
    }

    const event = getEventById(eventId);

    if (!event) {
      response.status(404).json({ message: "Event not found." });
      return;
    }

    const importedCount = importGuests(event.id, parsed.data.guests);

    if (!importedCount) {
      response.status(409).json({ message: "Every imported guest was already listed." });
      return;
    }

    createAuditLog({
      actorUserId: authRequest.user.id,
      action: "GUESTS_IMPORTED",
      entityType: "EVENT",
      entityId: event.id,
      summary: `${authRequest.user.username} imported ${importedCount} guest${importedCount === 1 ? "" : "s"} into event ${event.name}.`,
      metadata: {
        eventId: event.id,
        eventName: event.name,
        importedCount,
      },
    });

    broadcastCollectionsInvalidated({
      collections: ["events"],
      reason: "guests.imported",
      entityId: event.id,
      eventId: event.id,
    });

    response.status(201).json({ importedCount });
  }
);

eventsRouter.patch(
  "/:eventId/guests/:guestId/arrival",
  requireRole("ADMIN", "GUARD"),
  async (request, response) => {
    const authRequest = request as AuthenticatedRequest;
    const eventId = getRouteParam(request.params.eventId);
    const guestId = getRouteParam(request.params.guestId);
    const parsed = updateArrivalSchema.safeParse(request.body);

    if (!parsed.success) {
      response.status(400).json({ message: "Arrival state is required." });
      return;
    }

    const guest = getGuestForEvent(eventId, guestId);

    if (!guest) {
      response.status(404).json({ message: "Guest not found for this event." });
      return;
    }

    const updatedGuest = updateGuestArrival({
      eventId,
      guestId,
      arrived: parsed.data.arrived,
    });

    const event = getEventById(eventId);

    createAuditLog({
      actorUserId: authRequest.user.id,
      action: parsed.data.arrived ? "GUEST_MARKED_ARRIVED" : "GUEST_MARKED_PENDING",
      entityType: "GUEST",
      entityId: guestId,
      summary: `${authRequest.user.username} marked ${guest.fullName} as ${parsed.data.arrived ? "arrived" : "pending"}${event ? ` for event ${event.name}` : ""}.`,
      metadata: {
        eventId,
        eventName: event?.name ?? null,
        guestId,
        guestName: guest.fullName,
        arrived: parsed.data.arrived,
      },
    });

    broadcastCollectionsInvalidated({
      collections: ["events"],
      reason: parsed.data.arrived ? "guest.arrived" : "guest.pending",
      entityId: guestId,
      eventId,
      guestId,
    });

    response.json({ guest: updatedGuest });
  }
);

