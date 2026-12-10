import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLedgerStore } from '@/store/ledgerStore';
import { cashBalance, payables, receivables } from '@/lib/ledger';
import { useMoney } from '@/lib/scheduleLabels';
import { TxnForm } from '@/components/ledger/TxnForm';
import { SummaryTab } from '@/components/ledger/SummaryTab';
import { TransactionsTab } from '@/components/ledger/TransactionsTab';
import { ContractsTab } from '@/components/ledger/ContractsTab';
import { InstructorsTab } from '@/components/ledger/InstructorsTab';
import { FundsTab } from '@/components/ledger/FundsTab';
import { PnlTab } from '@/components/ledger/PnlTab';
import { CashFlowTab } from '@/components/ledger/CashFlowTab';
import { SettingsTab } from '@/components/ledger/SettingsTab';
import { CloudStatus } from '@/components/ledger/CloudStatus';
import { ExcelButton } from '@/components/ledger/ExcelButton';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Landmark, Plus } from 'lucide-react';

const TABS = ['summary', 'transactions', 'contracts', 'instructors', 'funds', 'pnl', 'cash', 'settings'] as const;

/** CMind's books: summary, entries, school contracts, instructors, funds, P&L, cash flow and settings. */
export function Finance() {
  const { t } = useTranslation();
  const money = useMoney();
  const { settings, txns } = useLedgerStore();
  const [tab, setTab] = useState<(typeof TABS)[number]>('summary');
  const [adding, setAdding] = useState(false);
  const cash = cashBalance(settings, txns);

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold flex items-center gap-2"><Landmark className="w-7 h-7 text-primary" />{t('ledger.title', { name: settings.companyName })}</h1>
          <p className="text-muted-foreground mt-1">{t('ledger.subtitle')}</p>
          <div className="mt-3"><CloudStatus /></div>
        </div>
        <div className="flex flex-wrap gap-2">
          <ExcelButton />
          <Button onClick={() => setAdding(true)}><Plus className="w-4 h-4 me-2" />{t('ledger.newTxn')}</Button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3 stagger">
        {[
          { label: t('ledger.cash'), value: cash, tone: cash < 0 },
          { label: t('ledger.owedToUs'), value: receivables(txns) },
          { label: t('ledger.weOwe'), value: payables(txns) },
        ].map(k => (
          <Card key={k.label}><CardContent className="p-4">
            <p className="text-sm text-muted-foreground">{k.label}</p>
            <p className={`text-2xl font-bold mt-1 tabular-nums ${k.tone ? 'text-red-600' : ''}`}>{money(k.value)}</p>
          </CardContent></Card>
        ))}
      </div>

      <Tabs value={tab} onValueChange={v => setTab(v as typeof tab)}>
        <TabsList className="flex-wrap h-auto justify-start">
          {TABS.map(k => <TabsTrigger key={k} value={k}>{t(`ledger.tabs.${k}`)}</TabsTrigger>)}
        </TabsList>
        <TabsContent value="summary" className="mt-6"><SummaryTab /></TabsContent>
        <TabsContent value="transactions" className="mt-6"><TransactionsTab /></TabsContent>
        <TabsContent value="contracts" className="mt-6"><ContractsTab /></TabsContent>
        <TabsContent value="instructors" className="mt-6"><InstructorsTab /></TabsContent>
        <TabsContent value="funds" className="mt-6"><FundsTab /></TabsContent>
        <TabsContent value="pnl" className="mt-6"><PnlTab /></TabsContent>
        <TabsContent value="cash" className="mt-6"><CashFlowTab /></TabsContent>
        <TabsContent value="settings" className="mt-6"><SettingsTab /></TabsContent>
      </Tabs>

      <Dialog open={adding} onOpenChange={setAdding}>
        <DialogContent className="max-w-2xl">{adding && <TxnForm onDone={() => setAdding(false)} />}</DialogContent>
      </Dialog>
    </div>
  );
}
