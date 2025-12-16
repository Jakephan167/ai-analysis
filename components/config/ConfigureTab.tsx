'use client'

import { Button, Card, CardContent, CardHeader, Switch } from '@/components/ui'
import { useAppStore } from '@/store'

export default function ConfigureTab({ onNext }: { onNext: () => void }) {
  const { weights, setWeights, currency, setCurrency, goal, setGoal } = useAppStore()

  const resetToDefaults = () => {
    setWeights({ wCpa: 0.3, wCtr: 0, wCvr: 0.2, wConversions: 0.5, volumeTempering: weights.volumeTempering })
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div className="font-semibold">Weights</div>
            <Button variant="outline" size="sm" onClick={resetToDefaults}>
              Reset to Defaults
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="text-sm text-muted-foreground mb-4">
            Performance Score Formula: (50% × Conversions_norm) + (30% × CPA_norm) + (20% × CVR_norm)
            <br />
            <span className="text-xs">Normalization: CVR_norm = CVR/max(CVR), CPA_norm = 1 - CPA/max(CPA), Conversions_norm = Conversions/max(Conversions)</span>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="font-semibold">Options</div>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-sm font-medium">Goal</div>
              <div className="text-xs text-muted-foreground">Select optimization goal</div>
            </div>
            <select className="h-10 rounded-xl border px-3" value={goal} onChange={(e) => setGoal(e.target.value as any)}>
              <option value="conversion">Conversion</option>
              <option value="view" disabled>View (coming soon)</option>
            </select>
          </div>
          <div className="flex items-center justify-between">
            <div>
              <div className="text-sm font-medium">Volume tempering</div>
              <div className="text-xs text-muted-foreground">Multiply by clamp(volume_adjustment / 3, 0.6, 1.0)</div>
            </div>
            <Switch checked={weights.volumeTempering} onCheckedChange={(v) => setWeights({ ...weights, volumeTempering: v })} />
          </div>
          <div className="flex items-center justify-between">
            <div className="text-sm font-medium">Currency</div>
            <select className="h-10 rounded-xl border px-3" value={currency} onChange={(e) => setCurrency(e.target.value as any)}>
              {['USD','EUR','GBP','JPY'].map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
        </CardContent>
      </Card>

      <div className="flex justify-end"><Button onClick={onNext}>Go to Ranking</Button></div>
    </div>
  )
}


