'use client';

import React, { useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/select';
import { AlertTriangle, Loader2 } from 'lucide-react';
import type { IncidentType, IncidentStatus } from '@/lib/safety/types';
import { saveSafetyIncident } from '@/lib/services/safetyService';
import { useToast } from '@/hooks/use-toast';
import { format } from 'date-fns';
import { useTranslation } from '@/hooks/use-translation';

interface SafetyNewIncidentModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess: () => void;
  currentUserEmail?: string;
  currentUserName?: string;
}

const INCIDENT_TYPES: IncidentType[] = [
  '낙상/넘어짐',
  '충돌/부딪힘',
  '베임/찰과상',
  '체육활동 부상',
  '화상',
  '교통/통학로 안전',
  '기타',
];

export function SafetyNewIncidentModal({
  open,
  onOpenChange,
  onSuccess,
  currentUserEmail = '',
  currentUserName = '안전지도교사',
}: SafetyNewIncidentModalProps) {
  const { t } = useTranslation();
  const { toast } = useToast();
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [incidentDate, setIncidentDate] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [incidentTime, setIncidentTime] = useState(format(new Date(), 'HH:mm'));
  const [location, setLocation] = useState('');
  const [type, setType] = useState<IncidentType>('낙상/넘어짐');
  const [victimName, setVictimName] = useState('');
  const [victimGradeClass, setVictimGradeClass] = useState('');
  const [description, setDescription] = useState('');
  const [firstAidGiven, setFirstAidGiven] = useState('');
  const [guardianNotified, setGuardianNotified] = useState(false);
  const [guardianNotificationTime, setGuardianNotificationTime] = useState('');
  const [followUpPlan, setFollowUpPlan] = useState('');
  const [status, setStatus] = useState<IncidentStatus>('RECEIVED');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!victimName.trim() || !location.trim() || !description.trim()) {
      toast({
        variant: 'destructive',
        title: t('c.safety.SafetyNewIncidentModal.7'),
        description: t('c.safety.SafetyNewIncidentModal.8'),
      });
      return;
    }

    setIsSubmitting(true);
    try {
      await saveSafetyIncident({
        incidentDate,
        incidentTime,
        location: location.trim(),
        type,
        victimName: victimName.trim(),
        victimGradeClass: victimGradeClass.trim() || undefined,
        victimType: 'STUDENT',
        description: description.trim(),
        firstAidGiven: firstAidGiven.trim() || '현장 기본 조치',
        guardianNotified,
        guardianNotificationTime: guardianNotified ? (guardianNotificationTime || format(new Date(), 'HH:mm')) : undefined,
        followUpPlan: followUpPlan.trim() || '담임 및 안전담당 교사 사후 지도',
        handlerName: currentUserName,
        handlerEmail: currentUserEmail,
        status,
      });

      toast({
        title: t('c.safety.SafetyNewIncidentModal.11'),
        description: t('c.safety.SafetyNewIncidentModal.12', { victimName }),
      });
      onSuccess();
      onOpenChange(false);
      // 폼 리셋
      setVictimName('');
      setVictimGradeClass('');
      setLocation('');
      setDescription('');
      setFirstAidGiven('');
      setFollowUpPlan('');
      setGuardianNotified(false);
    } catch (e) {
      toast({
        variant: 'destructive',
        title: t('c.safety.SafetyNewIncidentModal.13'),
        description: t('c.safety.SafetyNewIncidentModal.14'),
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md sm:max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-base sm:text-lg font-black text-slate-900 flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 text-amber-600" />
            {t('c.safety.SafetyNewIncidentModal.15')}
          </DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-3.5 py-1">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label className="text-xs font-bold text-slate-700">{t('c.safety.SafetyNewIncidentModal.16')}</Label>
              <Input
                type="date"
                value={incidentDate}
                onChange={e => setIncidentDate(e.target.value)}
                className="h-8 text-xs bg-slate-50"
                required
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs font-bold text-slate-700">{t('c.safety.SafetyNewIncidentModal.17')}</Label>
              <Input
                type="time"
                value={incidentTime}
                onChange={e => setIncidentTime(e.target.value)}
                className="h-8 text-xs bg-slate-50"
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label className="text-xs font-bold text-slate-700">{t('c.safety.SafetyNewIncidentModal.18')}</Label>
              <Select value={type} onValueChange={(val) => setType(val as IncidentType)}>
                <SelectTrigger className="h-8 text-xs bg-slate-50 font-bold">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {INCIDENT_TYPES.map(t => (
                    <SelectItem key={t} value={t} className="text-xs font-medium">{t}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs font-bold text-slate-700">{t('c.safety.SafetyNewIncidentModal.19')}</Label>
              <Input
                value={location}
                onChange={e => setLocation(e.target.value)}
                placeholder={t('c.safety.SafetyNewIncidentModal.20')}
                className="h-8 text-xs bg-slate-50"
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label className="text-xs font-bold text-slate-700">{t('c.safety.SafetyNewIncidentModal.21')}</Label>
              <Input
                value={victimName}
                onChange={e => setVictimName(e.target.value)}
                placeholder={t('student.name_placeholder')}
                className="h-8 text-xs bg-slate-50"
                required
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs font-bold text-slate-700">{t('c.safety.SafetyNewIncidentModal.22')}</Label>
              <Input
                value={victimGradeClass}
                onChange={e => setVictimGradeClass(e.target.value)}
                placeholder={t('c.safety.SafetyNewIncidentModal.23')}
                className="h-8 text-xs bg-slate-50"
              />
            </div>
          </div>

          <div className="space-y-1">
            <Label className="text-xs font-bold text-slate-700">{t('c.safety.SafetyNewIncidentModal.24')}</Label>
            <Textarea
              value={description}
              onChange={e => setDescription(e.target.value)}
              placeholder={t('c.safety.SafetyNewIncidentModal.25')}
              rows={2}
              className="text-xs bg-slate-50 resize-none"
              required
            />
          </div>

          <div className="space-y-1">
            <Label className="text-xs font-bold text-slate-700">{t('c.safety.SafetyNewIncidentModal.26')}</Label>
            <Input
              value={firstAidGiven}
              onChange={e => setFirstAidGiven(e.target.value)}
              placeholder={t('c.safety.SafetyNewIncidentModal.27')}
              className="h-8 text-xs bg-slate-50"
            />
          </div>

          <div className="p-2.5 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-800">{t('c.safety.SafetyNewIncidentModal.28')}</span>
              <Switch
                checked={guardianNotified}
                onCheckedChange={setGuardianNotified}
              />
            </div>
            {guardianNotified && (
              <div className="pt-1 flex items-center gap-2">
                <Label className="text-[11px] text-slate-600 shrink-0">{t('c.safety.SafetyNewIncidentModal.29')}</Label>
                <Input
                  type="time"
                  value={guardianNotificationTime || format(new Date(), 'HH:mm')}
                  onChange={e => setGuardianNotificationTime(e.target.value)}
                  className="h-7 text-xs bg-white w-32"
                />
              </div>
            )}
          </div>

          <div className="space-y-1">
            <Label className="text-xs font-bold text-slate-700">{t('c.safety.SafetyNewIncidentModal.30')}</Label>
            <Input
              value={followUpPlan}
              onChange={e => setFollowUpPlan(e.target.value)}
              placeholder={t('c.safety.SafetyNewIncidentModal.31')}
              className="h-8 text-xs bg-slate-50"
            />
          </div>

          <DialogFooter className="pt-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onOpenChange(false)}
              className="text-xs"
            >
              {t('cancel')}
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={isSubmitting}
              className="text-xs font-bold bg-amber-600 hover:bg-amber-700 text-white"
            >
              {isSubmitting ? <Loader2 className="w-3.5 h-3.5 animate-spin mr-1" /> : <AlertTriangle className="w-3.5 h-3.5 mr-1" />}
              {t('c.safety.SafetyNewIncidentModal.32')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
