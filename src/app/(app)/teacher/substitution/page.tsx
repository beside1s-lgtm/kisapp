'use client';

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { UserPlus, Construction } from 'lucide-react';
import { useTranslation } from '@/hooks/use-translation';

export default function SubstitutionPage() {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col items-center justify-center min-h-[60vh] p-4 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <Card className="max-w-2xl w-full border-t-4 border-t-emerald-500 shadow-2xl overflow-hidden backdrop-blur-sm bg-card/80">
        <CardHeader className="text-center pb-2 bg-muted/30 border-b">
          <div className="mx-auto bg-emerald-50 w-16 h-16 rounded-full flex items-center justify-center mb-4 border border-emerald-100">
            <UserPlus className="w-8 h-8 text-emerald-500" />
          </div>
          <CardTitle className="text-3xl font-bold font-headline tracking-tight">{t('ui.feature.teacher-substitution')}</CardTitle>
          <CardDescription className="text-lg mt-2 font-medium">{t('p.teacher.substitution.1')}</CardDescription>
        </CardHeader>
        <CardContent className="p-10 flex flex-col items-center gap-6">
          <div className="flex items-center gap-3 text-amber-600 bg-amber-50 px-6 py-3 rounded-full border border-amber-200">
            <Construction className="w-5 h-5" />
            <span className="font-bold">{t('p.teacher.substitution.2')}</span>
          </div>
          <p className="text-muted-foreground text-center leading-relaxed">
            {t('p.teacher.substitution.3')}<br />
            {t('p.teacher.substitution.4')}
          </p>
          
          <div className="grid grid-cols-2 gap-4 w-full mt-4">
            {[t('p.teacher.substitution.5'), t('p.teacher.substitution.6')].map((item) => (
              <div key={item} className="bg-muted/50 p-4 rounded-xl text-center text-sm font-bold border border-border/50 hover:bg-muted transition-colors">
                {item}
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
