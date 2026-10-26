// Development-only fixtures for intrinsic control sizing in compact form layouts.
import React from "react";
import { createRoot } from "react-dom/client";
import { Input } from "../src/components/ui/input";
import { Textarea } from "../src/components/ui/textarea";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "../src/components/ui/select";
import "../src/styles.css";

const longValue = "International advanced language programme — America/Argentina/Buenos_Aires";
createRoot(document.getElementById("root")!).render(
  <main className="mx-auto max-w-xl space-y-5 p-6">
    <form className="grid gap-4 rounded-xl border p-6">
      <fieldset className="grid gap-3">
        <legend>Native controls inside a fieldset</legend>
        <label className="block">
          Teacher
          <select className="w-full rounded border p-3">
            <option>{longValue}</option>
          </select>
        </label>
        <label className="block">
          Notes
          <textarea className="w-full rounded border p-3" defaultValue={longValue} />
        </label>
      </fieldset>
      <div className="grid grid-cols-2 gap-4">
        <label>
          Price
          <Input type="number" defaultValue="123456789" />
        </label>
        <label>
          Discount
          <Input type="number" defaultValue="123456" />
        </label>
      </div>
      <div className="grid grid-cols-2 gap-4">
        <label>
          Date
          <Input type="date" defaultValue="2026-10-26" />
        </label>
        <label>
          Time
          <Input type="time" defaultValue="12:30" />
        </label>
      </div>
      <label className="block">
        Date and time
        <Input type="datetime-local" defaultValue="2026-10-26T12:30" />
      </label>
      <div className="flex gap-2">
        <Input aria-label="Search" defaultValue={longValue} />
        <button type="button" className="shrink-0 rounded border p-2">
          Search
        </button>
      </div>
      <label className="block">
        Shared textarea
        <Textarea defaultValue={longValue} />
      </label>
      <label className="block">
        Programme
        <Select defaultValue="long">
          <SelectTrigger aria-label="Programme">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="long">{longValue}</SelectItem>
          </SelectContent>
        </Select>
      </label>
      <Input aria-label="Limited width" className="max-w-40" />
      <label>
        <input type="checkbox" defaultChecked /> Keep native checkbox sizing
      </label>
    </form>
  </main>,
);
