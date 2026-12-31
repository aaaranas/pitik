"use client";

import { Suspense, useEffect, useState } from "react";
import { AccountPanel } from "./account-panel";
import { InstallRow } from "@/components/pwa/install-tip";
import { CameraReport } from "./camera-report";
import { useToast } from "@/components/providers/toast-provider";
import { Button } from "@/components/ui/button";
import { SwitchRow } from "@/components/ui/controls";
import { Page, PageHeader, Section } from "@/components/ui/page";
import { Modal, SheetRoot } from "@/components/ui/sheet";
import { useCapability } from "@/hooks/use-now";
import { useSettings } from "@/hooks/use-store";
import { eraseAllData, storageReport, type StorageReport } from "@/lib/db/repo";
import { canVibrate } from "@/lib/feedback";
import type { Settings } from "@/lib/db/types";
import { formatBytes, formatCount } from "@/lib/utils";

/**
 * Keys of `Settings` whose value is a boolean.
 *
 * `-?` strips optionality before the check: without it, optional keys make the
 * mapped type optional too and `undefined` leaks into the union.
 */
type BooleanSetting = {
  [K in keyof Settings]-?: Settings[K] extends boolean ? K : never;
}[keyof Settings];

const CAMERA_SWITCHES: { field: BooleanSetting; label: string; hint: string }[] = [
  {
    field: "shutterSound",
    label: "Shutter sound",
    hint: "A synthesised leaf-shutter click. Nothing is recorded.",
  },
  {
    field: "haptics",
    label: "Haptics",
    hint: "A short buzz on capture and on each countdown tick.",
  },
  {
    field: "mirrorSelfie",
    label: "Mirror selfies",
    hint: "Save front-camera photos the way you saw them in the preview.",
  },
  {
    field: "dateStamp",
    label: "Date stamp",
    hint: "Burns the date into the corner of each photo, the way a camera back did.",
  },
  {
    field: "screenFlash",
    label: "Screen flash",
    hint: "Front cameras have no lamp, so the screen lights you instead just before the shutter.",
  },
  {
    field: "gridOverlay",
    label: "Composition grid",
    hint: "Thirds guides over the viewfinder.",
  },
  {
    field: "livePreview",
    label: "Live filter preview",
    hint: "Turn off on older phones for a smoother viewfinder. Photos are still graded.",
  },
];

/**
 * Settings, and the privacy statement that justifies them.
 *
 * Everything here is a real, wired switch — there is no toggle that does
 * nothing. The privacy section is written as a claim the code has to keep, and
 * "erase everything" genuinely erases everything.
 */
export function SettingsScreen() {
  const { settings, update } = useSettings();
  const { toast } = useToast();
  const hasHaptics = useCapability(canVibrate);
  const [report, setReport] = useState<StorageReport | null>(null);
  const [confirmErase, setConfirmErase] = useState(false);

  useEffect(() => {
    void storageReport().then(setReport).catch(() => undefined);
  }, []);

  return (
    <Page>
      <PageHeader title="Settings" />

      <div className="grid gap-x-12 lg:grid-cols-2">
        <div>
          <Section label="Camera" hue="sun" className="mt-6">
            <div className="card divide-y divide-paper-300">
              {CAMERA_SWITCHES.filter(({ field }) => field !== "haptics" || hasHaptics).map(({ field, label, hint }) => (
                <SwitchRow
                  key={field}
                  label={label}
                  hint={hint}
                  checked={settings ? Boolean(settings[field]) : false}
                  disabled={!settings}
                  onChange={(checked) => void update({ [field]: checked } as Partial<Settings>)}
                />
              ))}
            </div>
          </Section>
        </div>

        <div>
          <Section label="Backup" hue="pink" className="mt-8 lg:mt-6">
            {/* The panel reads the URL, which needs a boundary for the rest of
                the page to stay statically rendered. */}
            <Suspense fallback={<div className="card h-40" />}>
              <AccountPanel />
            </Suspense>
          </Section>

          <Section label="On this device" hue="leaf">
            <div className="card divide-y divide-paper-300">
              <InstallRow />
              <CameraReport />
              <div className="px-4 py-3.5">
                <p className="text-[0.9375rem] font-medium text-ink-900">Storage</p>
                <p className="mt-1 text-sm leading-snug text-ink-600">
            {report
              ? `${formatCount(report.rolls, "roll")}, ${formatCount(report.captures, "photo")}, ${formatCount(report.strips, "strip")} — about ${formatBytes(report.usage)}${
                  report.quota ? ` of ${formatBytes(report.quota)} available` : ""
                }.`
              : "Measuring…"}
                </p>
              </div>
              <div className="px-4 py-3.5">
                <Button variant="danger" className="w-full" onClick={() => setConfirmErase(true)}>
                  Erase everything on this device
                </Button>
              </div>
            </div>
          </Section>

          <Section label="Where your photos go" hue="ink">
            <ul className="card space-y-2.5 px-4 py-4 text-[0.9375rem] leading-relaxed text-ink-600">
          <li>
            Photos are written to this device&rsquo;s storage the moment you take them, and
            they stay there.
          </li>
          <li>
            Nothing is uploaded unless you turn on sync and sign in. There is no
            background upload and no &ldquo;anonymous&rdquo; telemetry.
          </li>
          <li>
            No analytics, no trackers, no third-party scripts. The QR codes and
            filters are generated on your device.
          </li>
          <li>
            Nothing is sent to an AI service. Every filter is arithmetic running in
            your browser.
          </li>
          <li>Sharing a photo hands it to the app you pick — Pitik never sees it.</li>
        </ul>
          </Section>
        </div>
      </div>

      <SheetRoot open={confirmErase} onOpenChange={setConfirmErase}>
        <Modal
          title="Erase everything?"
          description="Every roll, photo, and strip on this device will be deleted permanently. Anything you've already shared or saved elsewhere is unaffected."
          footer={
            <>
              <Button variant="outline" className="flex-1" onClick={() => setConfirmErase(false)}>
                Cancel
              </Button>
              <Button
                variant="danger"
                className="flex-1"
                onClick={async () => {
                  await eraseAllData();
                  setConfirmErase(false);
                  setReport(await storageReport());
                  toast("Everything has been erased.", { tone: "success" });
                }}
              >
                Erase
              </Button>
            </>
          }
        />
      </SheetRoot>
    </Page>
  );
}
