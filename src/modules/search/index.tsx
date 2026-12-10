"use client";
import { ModuleFrame } from "@/shell/ModuleFrame";
import { SearchPanel } from "@/shell/SearchPanel";

export default function SearchModule() {
  return (
    <ModuleFrame mod="search" hideTabs>
      <SearchPanel autoFocus />
    </ModuleFrame>
  );
}
