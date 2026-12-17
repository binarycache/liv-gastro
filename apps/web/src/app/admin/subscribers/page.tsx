"use client";

import { useEffect, useState } from "react";
import type { Subscription } from "@/lib/types";
import { formatDate, formatCurrency } from "@/lib/format";

export default function AdminSubscribersPage() {
  const [subs, setSubs] = useState<Subscription[]>([]);
  const [loading, setLoading] = useState(true);

  async function load() {
    setLoading(true);
    const res = await fetch("/api/subscriptions", { cache: "no-store" });
    setSubs(await res.json());
    setLoading(false);
  }

  useEffect(() => {
    load();
  }, []);

  const totalRevenue = subs.reduce((sum, s) => sum + s.price, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Subscribers</h1>
          <p className="text-slate-500">
            Patients with yearly health plans.
          </p>
        </div>
        <div className="card px-5 py-3">
          <p className="text-xs text-slate-400">Annual revenue</p>
          <p className="text-2xl font-bold text-teal-600">
            {formatCurrency(totalRevenue)}
          </p>
        </div>
      </div>

      <div className="card overflow-hidden">
        {loading ? (
          <p className="p-6 text-sm text-slate-500">Loading...</p>
        ) : subs.length === 0 ? (
          <p className="p-6 text-sm text-slate-500">No subscribers yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs uppercase text-slate-400">
                <tr>
                  <th className="px-6 py-3 font-medium">Patient</th>
                  <th className="px-6 py-3 font-medium">Plan</th>
                  <th className="px-6 py-3 font-medium">Period</th>
                  <th className="px-6 py-3 font-medium">Price</th>
                  <th className="px-6 py-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {subs.map((s) => (
                  <tr key={s.id}>
                    <td className="px-6 py-4">
                      <p className="font-medium text-slate-900">
                        {s.patientName}
                      </p>
                      <p className="text-xs text-slate-500">
                        {s.patientEmail}
                      </p>
                      <p className="text-xs text-slate-500">
                        {s.patientPhone}
                      </p>
                    </td>
                    <td className="px-6 py-4 text-slate-700">
                      {s.planName}
                    </td>
                    <td className="px-6 py-4 text-slate-600">
                      <p>{formatDate(s.startDate)}</p>
                      <p className="text-xs text-slate-400">
                        to {formatDate(s.endDate)}
                      </p>
                    </td>
                    <td className="px-6 py-4 font-semibold text-slate-900">
                      {formatCurrency(s.price)}/yr
                    </td>
                    <td className="px-6 py-4">
                      <span className="badge capitalize bg-teal-100 text-teal-700">
                        {s.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
