import type { APIRoute } from "astro";

export const prerender = true;

interface CalendarEvent {
    id: string;
    summary: string;
    start: string;
    end?: string;
    description?: string;
}

// All-day events (ISO dates, inclusive end) keep the file independent of time zones.
// Keep in sync with src/content/pages/konvens-2027/dates.mdx (checked by tests/browser/site-metadata.spec.ts).
const EVENTS: CalendarEvent[] = [
    { id: "conference", summary: "KONVENS 2027", start: "2027-09-06", end: "2027-09-09", description: "Trier University" },
    { id: "workshops-full", summary: "KONVENS 2027: Workshops, Tutorials, Shared Tasks (full day)", start: "2027-09-06" },
    { id: "workshops-half", summary: "KONVENS 2027: Workshops, Tutorials, Shared Tasks (half day)", start: "2027-09-07" },
    { id: "welcome", summary: "KONVENS 2027: Welcome Reception (19:00 CEST)", start: "2027-09-07" },
    { id: "social", summary: "KONVENS 2027: Social Event (19:00 CEST)", start: "2027-09-08" },
    { id: "proposals", summary: "KONVENS 2027 deadline: Workshop, Tutorial & Shared Task proposals", start: "2027-01-24", description: "23:59 CET (Europe/Berlin)" },
    { id: "proposal-notification", summary: "KONVENS 2027: Proposal acceptance notification", start: "2027-02-15" },
    { id: "paper-submission", summary: "KONVENS 2027 deadline: Conference paper submission", start: "2027-04-25", description: "23:59 CEST (Europe/Berlin)" },
    { id: "paper-notification", summary: "KONVENS 2027: Paper acceptance notification", start: "2027-07-12" },
    { id: "paper-camera-ready", summary: "KONVENS 2027 deadline: Paper camera-ready", start: "2027-07-25", description: "23:59 CEST (Europe/Berlin)" },
    { id: "workshop-camera-ready", summary: "KONVENS 2027 deadline: Workshop & Shared Task camera-ready", start: "2027-08-01", description: "23:59 CEST (Europe/Berlin)" },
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
