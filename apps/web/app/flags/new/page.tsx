"use client";

import { FlagEditor } from "@/components/FlagEditor";
import { useEnv } from "@/components/EnvProvider";

export default function NewFlagPage() {
  const { envKey } = useEnv();
  return <FlagEditor envKey={envKey} isNew />;
}
