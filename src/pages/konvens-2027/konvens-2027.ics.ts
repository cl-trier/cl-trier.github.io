import type { APIRoute } from "astro";
import { DATES, timeZoneName } from "@lib/konvens";

export const prerender = true;

interface CalendarEvent {
    id: string;
    summary: string;
    start: string;
    end?: string;
    description?: string;
}

// "deadline" events end at 23:59 local time, given in their description
const deadline = (date: string) => ({ start: date, description: `23:59 ${timeZoneName(date)} (Europe/Berlin)` });

// All-day events (ISO dates, inclusive end) keep the file independent of time zones.
const EVENTS: CalendarEvent[] = [
    { id: "conference", summary: "KONVENS 2027", ...DATES.conference, description: "Trier University" },
    { id: "workshops-full", summary: "KONVENS 2027: Workshops, Tutorials, Shared Tasks (full day)", start: DATES.workshops.start },
    { id: "workshops-half", summary: "KONVENS 2027: Workshops, Tutorials, Shared Tasks (half day)", start: DATES.workshops.end },
    { id: "welcome", summary: "KONVENS 2027: Welcome Reception (19:00 CEST)", start: DATES.welcome },
    { id: "social", summary: "KONVENS 2027: Social Event (19:00 CEST)", start: DATES.social },
    { id: "proposals", summary: "KONVENS 2027 deadline: Workshop, Tutorial & Shared Task proposals", ...deadline(DATES.proposals) },
    { id: "proposal-notification", summary: "KONVENS 2027: Proposal acceptance notification", start: DATES.proposalNotification },
    { id: "paper-submission", summary: "KONVENS 2027 deadline: Conference paper submission", ...deadline(DATES.paperSubmission) },
    { id: "paper-notification", summary: "KONVENS 2027: Paper acceptance notification", start: DATES.paperNotification },
    { id: "paper-camera-ready", summary: "KONVENS 2027 deadline: Paper camera-ready", ...deadline(DATES.paperCameraReady) },
    { id: "workshop-camera-ready", summary: "KONVENS 2027 deadline: Workshop & Shared Task camera-ready", ...deadline(DATES.workshopCameraReady) },
];

const compact = (date: string) => date.replaceAll("-", "");

const nextDay = (date: string) => {
    const next = new Date(`${date}T00:00:00Z`);
    next.setUTCDate(next.getUTCDate() + 1);
    return compact(next.toISOString().slice(0, 10));
};

const escapeText = (text: string) => text.replace(/[\\;,]/g, "\\$&").replace(/\n/g, "\\n");

const encoder = new TextEncoder();

// fold lines at 75 octets as required by RFC 5545
const fold = (line: string) => {
    const parts: string[] = [];
    let current = "";
    let size = 0;
    for (const char of line) {
        const charSize = encoder.encode(char).length;
        const limit = parts.length === 0 ? 75 : 74;
        if (size + charSize > limit) {
            parts.push(current);
            current = "";
            size = 0;
        }
        current += char;
        size += charSize;
    }
    parts.push(current);
    return parts.join("\r\n ");
};

export const GET: APIRoute = ({ site }) => {
    const host = new URL("/", site).hostname;
    const url = new URL("/konvens-2027/dates/", site).href;
    const stamp = "20260101T000000Z";

    const lines = [
        "BEGIN:VCALENDAR",
        "VERSION:2.0",
        "PRODID:-//CL-Trier//KONVENS 2027//EN",
        "CALSCALE:GREGORIAN",
        "METHOD:PUBLISH",
        "X-WR-CALNAME:KONVENS 2027",
        ...EVENTS.flatMap(({ id, summary, start, end = start, description }) => [
            "BEGIN:VEVENT",
            `UID:${id}@konvens-2027.${host}`,
            `DTSTAMP:${stamp}`,
            `DTSTART;VALUE=DATE:${compact(start)}`,
            `DTEND;VALUE=DATE:${nextDay(end)}`,
            `SUMMARY:${escapeText(summary)}`,
            ...(description ? [`DESCRIPTION:${escapeText(description)}`] : []),
            `URL:${url}`,
            "END:VEVENT",
        ]),
        "END:VCALENDAR",
    ];

    return new Response(`${lines.map(fold).join("\r\n")}\r\n`, {
        headers: { "Content-Type": "text/calendar; charset=utf-8" },
    });
};
