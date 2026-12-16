
'use client';

import { useState, useMemo, useEffect } from 'react';
import { useAuth } from '@/hooks/use-auth';
import {
  getTournaments,
  updateTournament,
  saveTournament,
  deleteTournament,
} from '@/lib/services/peService';
import { Tournament, Match, Team, TeamGroup, Student } from '@/lib/pe/types';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import {
  Loader2,
  Trash2,
  RefreshCw,
  Swords,
  Printer,
  FileSpreadsheet,
  Trophy as TrophyIcon,
  Calendar as CalendarIcon,
  Pencil,
  Save,
} from 'lucide-react';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogClose,
  DialogDescription,
  DialogTrigger,
} from '@/components/ui/dialog';
import { v4 as uuidv4 } from 'uuid';
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from '@/components/ui/select';
import {
  Popover,
  PopoverTrigger,
  PopoverContent,
} from '@/components/ui/popover';
import { Calendar as CalendarComponent } from '@/components/ui/calendar';
import { format } from 'date-fns';
import { cn } from '@/lib/utils';
import Link from 'next/link';
import { useTranslation } from '@/hooks/use-translation';

const nextPowerOfTwo = (n: number): number => {
  if (n <= 0) return 1;
  let power = 1;
  while (power < n) {
    power *= 2;
  }
  return power;
};

function generateTournamentBracket(teams: Team[]): { matches: Match[] } {
  const shuffledTeams = [...teams].sort(() => Math.random() - 0.5);
  const numTeams = shuffledTeams.length;
  let allMatches: Match[] = [];

  if (numTeams < 2) return { matches: [] };

  const totalSlots = nextPowerOfTwo(numTeams);
  const numByes = totalSlots - numTeams;
  const numRound1Matches = (numTeams - numByes) / 2;

  const round1Matches: Match[] = [];
  const byeTeams = shuffledTeams.slice(0, numByes);
  const playingTeams = shuffledTeams.slice(numByes);

  for (let i = 0; i < numRound1Matches; i++) {
    const match: Match = {
      id: uuidv4(),
      round: 1,
      matchNumber: i + 1,
      teamAId: playingTeams[i * 2].id,
      teamBId: playingTeams[i * 2 + 1].id,
      scoresA: [0],
      scoresB: [0],
      winnerId: null,
      status: 'scheduled',
      nextMatchId: null,
      nextMatchSlot: null,
    };
    round1Matches.push(match);
  }
  allMatches.push(...round1Matches);

  let round2Entrants: ({ type: 'winner'; matchId: string } | { type: 'bye'; teamId: string })[] = [];
  round1Matches.forEach((match) => round2Entrants.push({ type: 'winner', matchId: match.id }));
  byeTeams.forEach((team) => round2Entrants.push({ type: 'bye', teamId: team.id }));

  const distributedEntrants = [];
  let byeIndex = 0;
  let winnerIndex = 0;
  const byeEntrants = round2Entrants.filter((e) => e.type === 'bye');
  const winnerEntrants = round2Entrants.filter((e) => e.type === 'winner');

  while (byeIndex < byeEntrants.length || winnerIndex < winnerEntrants.length) {
    if (winnerIndex < winnerEntrants.length) distributedEntrants.push(winnerEntrants[winnerIndex++]);
    if (byeIndex < byeEntrants.length) distributedEntrants.push(byeEntrants[byeIndex++]);
  }

  let currentRoundEntrants = distributedEntrants;
  let currentRound = 2;

  while (currentRoundEntrants.length > 1) {
    const nextRoundMatches: Match[] = [];
    for (let i = 0; i < currentRoundEntrants.length / 2; i++) {
      const entrantA = currentRoundEntrants[i * 2];
      const entrantB = currentRoundEntrants[i * 2 + 1];

      const newMatch: Match = {
        id: uuidv4(),
        round: currentRound,
        matchNumber: i + 1,
        teamAId: null,
        teamBId: null,
        scoresA: [0],
        scoresB: [0],
        winnerId: null,
        status: 'scheduled',
        nextMatchId: null,
        nextMatchSlot: null,
      };

      if (entrantA.type === 'bye') {
        newMatch.teamAId = entrantA.teamId;
      } else {
        const prevMatch = allMatches.find((m) => m.id === entrantA.matchId);
        if (prevMatch) {
          prevMatch.nextMatchId = newMatch.id;
          prevMatch.nextMatchSlot = 'A';
        }
      }

      if (entrantB.type === 'bye') {
        newMatch.teamBId = entrantB.teamId;
      } else {
        const prevMatch = allMatches.find((m) => m.id === entrantB.matchId);
        if (prevMatch) {
          prevMatch.nextMatchId = newMatch.id;
          prevMatch.nextMatchSlot = 'B';
        }
      }

      nextRoundMatches.push(newMatch);
    }
    allMatches.push(...nextRoundMatches);
    currentRoundEntrants = nextRoundMatches.map((m) => ({ type: 'winner', matchId: m.id }));
    currentRound++;
  }

  return { matches: allMatches };
}

function generateRoundRobinMatches(teams: Team[]): { matches: Match[] } {
  if (teams.length < 2) return { matches: [] };
  let matchPairs: [Team, Team][] = [];
  for (let i = 0; i < teams.length; i++) {
    for (let j = i + 1; j < teams.length; j++) {
      matchPairs.push([teams[i], teams[j]]);
    }
  }
  const allMatches: Match[] = matchPairs.map((pair, index) => ({
    id: uuidv4(),
    round: 1,
    matchNumber: index + 1,
    teamAId: pair[0].id,
    teamBId: pair[1].id,
    scoresA: [0],
    scoresB: [0],
    winnerId: null,
    status: 'scheduled',
    nextMatchId: null,
    nextMatchSlot: null,
  }));
  return { matches: allMatches };
}

interface TournamentManagementProps {
  onTournamentUpdate?: () => void;
  onTeamsUpdate?: () => void;
  allTeamGroups?: TeamGroup[];
  teams?: TeamGroup[];
  allStudents?: Student[];
}

export default function TournamentManagement({ 
  onTournamentUpdate, 
  onTeamsUpdate, 
  allTeamGroups: propTeamGroups, 
  teams, 
  allStudents = [] 
}: TournamentManagementProps) {
  const { t } = useTranslation();
  const allTeamGroups = propTeamGroups || teams || [];
  const handleUpdate = onTournamentUpdate || onTeamsUpdate || (() => {});
  const { user } = useAuth(); const school = 'KISH';
  const { toast } = useToast();
  const [tournaments, setTournaments] = useState<Tournament[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [selectedTournamentId, setSelectedTournamentId] = useState('');
  const [tournamentName, setTournamentName] = useState('');
  const [selectedSport, setSelectedSport] = useState<Tournament['sport']>('soccer');
  const [tournamentType, setTournamentType] = useState<'tournament' | 'league' | 'individual-league'>('tournament');
  const [tournamentDate, setTournamentDate] = useState<Date | undefined>(new Date());
  const [selectedTeamGroupId, setSelectedTeamGroupId] = useState('');
  const [currentTournament, setCurrentTournament] = useState<Tournament | null>(null);
  
  const [isUpdatingMatch, setIsUpdatingMatch] = useState(false);

  useEffect(() => {
    async function load() {
      if (!school) return;
      setIsLoading(true);
      try {
        const data = await getTournaments(school);
        setTournaments(data);
      } finally { setIsLoading(false); }
    }
    load();
  }, [school]);

  const handleCreateTournament = async () => {
    if (!school || !tournamentName || !selectedTeamGroupId) {
      toast({ variant: 'destructive', title: t('c.pe.TournamentManagement.1'), description: t('c.pe.TournamentManagement.2') });
      return;
    }
    
    setIsLoading(true);
    try {
      const group = allTeamGroups.find(g => g.id === selectedTeamGroupId);
      if (!group) throw new Error("Team group not found");

      const teamsForBracket = group.teams.map((t, i) => ({ 
        ...t, 
        id: uuidv4(), 
        name: t.name || `${group.description} 팀 ${i+1}` 
      }));

      const { matches } = tournamentType === 'tournament' 
        ? generateTournamentBracket(teamsForBracket)
        : generateRoundRobinMatches(teamsForBracket);

      const newT = await saveTournament({
        school, 
        name: tournamentName, 
        sport: selectedSport,
        type: tournamentType, 
        teams: teamsForBracket, 
        matches,
        teamGroupId: selectedTeamGroupId,
        date: tournamentDate ? format(tournamentDate, 'yyyy-MM-dd') : undefined,
      });
      
      setTournaments([newT, ...tournaments]);
      setCurrentTournament(newT);
      setSelectedTournamentId(newT.id);
      toast({ title: t('c.pe.TournamentManagement.4') });
      handleUpdate();
    } catch (e) {
      console.error(e);
      toast({ variant: 'destructive', title: t('c.pe.TournamentManagement.5') });
    } finally { setIsLoading(false); }
  };

  const handleLoadTournament = (id: string) => {
    const t = tournaments.find(x => x.id === id);
    if (t) {
      setCurrentTournament(t);
      setSelectedTournamentId(t.id);
      setTournamentName(t.name);
      setSelectedSport(t.sport || 'soccer');
      setTournamentType(t.type);
    }
  };

  const handleDeleteTournament = async () => {
    if (!school || !selectedTournamentId) return;
    setIsLoading(true);
    try {
      await deleteTournament(school, selectedTournamentId);
      setTournaments(prev => prev.filter(t => t.id !== selectedTournamentId));
      setCurrentTournament(null);
      setSelectedTournamentId('');
      toast({ title: t('c.pe.TournamentManagement.6') });
      handleUpdate();
    } catch (error) {
      console.error("Failed to delete tournament:", error);
      toast({ variant: 'destructive', title: t('p.inbox.29') });
    } finally {
      setIsLoading(false);
    }
  };

  const handleUpdateMatchScore = async (matchId: string, team: 'A' | 'B', value: string) => {
    if (!currentTournament) return;
    const score = parseInt(value) || 0;
    const updatedMatches = currentTournament.matches.map(m => {
      if (m.id === matchId) {
        return {
          ...m,
          [team === 'A' ? 'scoresA' : 'scoresB']: [score]
        };
      }
      return m;
    });
    setCurrentTournament({ ...currentTournament, matches: updatedMatches });
  };

  const handleCompleteMatch = async (matchId: string) => {
    if (!currentTournament || !school) return;
    setIsUpdatingMatch(true);
    
    try {
      const matchIndex = currentTournament.matches.findIndex(m => m.id === matchId);
      const match = currentTournament.matches[matchIndex];
      
      const scoreA = (match.scoresA || [0]).reduce((a, b) => a + b, 0);
      const scoreB = (match.scoresB || [0]).reduce((a, b) => a + b, 0);
      
      if (scoreA === scoreB && currentTournament.type === 'tournament') {
        toast({ variant: 'destructive', title: t('c.pe.TournamentManagement.7'), description: t('c.pe.TournamentManagement.8') });
        setIsUpdatingMatch(false);
        return;
      }

      const winnerId = scoreA > scoreB ? match.teamAId : match.teamBId;
      const updatedMatch: Match = { ...match, winnerId, status: 'completed' };
      
      let newMatches = [...currentTournament.matches];
      newMatches[matchIndex] = updatedMatch;

      if (currentTournament.type === 'tournament' && updatedMatch.nextMatchId) {
        const nextMatchIndex = newMatches.findIndex(m => m.id === updatedMatch.nextMatchId);
        if (nextMatchIndex !== -1) {
          const nextMatch = { ...newMatches[nextMatchIndex] };
          if (updatedMatch.nextMatchSlot === 'A') {
            nextMatch.teamAId = winnerId;
          } else {
            nextMatch.teamBId = winnerId;
          }
          newMatches[nextMatchIndex] = nextMatch;
        }
      }

      await updateTournament(school, currentTournament.id, { matches: newMatches });
      setCurrentTournament({ ...currentTournament, matches: newMatches });
      toast({ title: t('c.pe.TournamentManagement.9') });
    } catch (e) {
      toast({ variant: 'destructive', title: t('c.document_form.10') });
    } finally {
      setIsUpdatingMatch(false);
    }
  };

  const handleResetMatch = async (matchId: string) => {
    if (!currentTournament || !school) return;
    setIsUpdatingMatch(true);
    try {
      const newMatches = currentTournament.matches.map(m => {
        if (m.id === matchId) {
          return { ...m, winnerId: null, status: 'scheduled' as const, scoresA: [0], scoresB: [0] };
        }
        return m;
      });
      await updateTournament(school, currentTournament.id, { matches: newMatches });
      setCurrentTournament({ ...currentTournament, matches: newMatches });
      toast({ title: t('c.pe.TournamentManagement.10') });
    } finally {
      setIsUpdatingMatch(false);
    }
  };

  const getTeamName = (teamId: string | null) => {
    if (!teamId) return t('c.pe.TournamentManagement.11');
    return currentTournament?.teams.find(t => t.id === teamId)?.name || t('lost_and_found.status.unknown');
  };

  const sportDisplayMap: Record<string, string> = {
    soccer: t('c.pe.TournamentManagement.12'),
    basketball: t('c.pe.TournamentManagement.13'),
    volleyball: t('c.pe.TournamentManagement.14'),
    baseball: t('c.pe.TournamentManagement.15'),
    dodgeball: t('c.pe.TournamentManagement.16'),
  etc: t('c.document_form.163')
};

function TournamentBracket({ matches, teams, getTeamName }: { matches: Match[], teams: Team[], getTeamName: (id: string | null) => string }) {
  const rounds = useMemo(() => {
    const r: Record<number, Match[]> = {};
    matches.forEach(m => {
      const roundKey = m.round as number;
      if (!r[roundKey]) r[roundKey] = [];
      r[roundKey].push(m);
    });
    return Object.keys(r).sort((a, b) => Number(a) - Number(b)).map(k => ({ round: Number(k), matches: r[Number(k)] }));
  }, [matches]);

  if (rounds.length === 0) return null;

  return (
    <div className="w-full overflow-x-auto py-8 bg-muted/20 rounded-xl border border-dashed border-primary/20 scrollbar-thin scrollbar-thumb-primary/20">
      <div className="flex gap-12 min-w-max px-8">
        {rounds.map((r, rIdx) => (
          <div key={r.round} className="flex flex-col justify-around gap-8 py-4">
            <h4 className="text-center font-black text-primary/40 uppercase tracking-tighter text-sm mb-4">ROUND {r.round}</h4>
            <div className="flex flex-col justify-around flex-1 gap-12">
              {r.matches.sort((a, b) => a.matchNumber - b.matchNumber).map((m, mIdx) => {
                const isWinnerA = m.winnerId && m.winnerId === m.teamAId;
                const isWinnerB = m.winnerId && m.winnerId === m.teamBId;
                
                return (
                  <div key={m.id} className="relative group">
                    {/* Visual Connector to next round */}
                    {rIdx < rounds.length - 1 && (
                      <div className={cn(
                        "absolute -right-12 top-1/2 w-12 h-px bg-primary/20 -z-10",
                        m.nextMatchSlot === 'A' ? "origin-left" : "origin-left"
                      )} />
                    )}
                    
                    <Card className={cn(
                      "w-48 shadow-sm transition-all border-2 overflow-hidden",
                      m.status === 'completed' ? "border-muted bg-muted/20" : "border-primary/20 hover:border-primary/50 hover:shadow-md"
                    )}>
                      <div className="bg-muted/50 px-2 py-1 text-[8px] font-black flex justify-between">
                        <span>MATCH {m.matchNumber}</span>
                        {m.status === 'completed' && <span className="text-green-600">DONE</span>}
                      </div>
                      <div className="divide-y divide-primary/5">
                        <div className={cn(
                          "flex justify-between items-center px-3 py-2 text-xs",
                          isWinnerA ? "bg-primary/10 font-black text-primary" : "text-foreground/70"
                        )}>
                          <span className="truncate flex-1">{getTeamName(m.teamAId)}</span>
                          <span className="font-mono bg-background/50 px-1.5 rounded">{m.scoresA?.[0] || 0}</span>
                        </div>
                        <div className={cn(
                          "flex justify-between items-center px-3 py-2 text-xs",
                          isWinnerB ? "bg-primary/10 font-black text-primary" : "text-foreground/70"
                        )}>
                          <span className="truncate flex-1">{getTeamName(m.teamBId)}</span>
                          <span className="font-mono bg-background/50 px-1.5 rounded">{m.scoresB?.[0] || 0}</span>
                        </div>
                      </div>
                    </Card>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

  return (
    <div className="space-y-6">
      <Card className="bg-transparent shadow-none border-none">
        <CardHeader>
          <CardTitle>{t('c.pe.TournamentManagement.17')}</CardTitle>
          <CardDescription>{t('c.pe.TournamentManagement.18')}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="flex flex-wrap gap-2 items-center p-4 border rounded-md bg-muted/50">
            <Select onValueChange={handleLoadTournament} value={selectedTournamentId}>
              <SelectTrigger className="flex-1 min-w-[200px]"><SelectValue placeholder={t('c.pe.TournamentManagement.19')} /></SelectTrigger>
              <SelectContent>{tournaments.map(t => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}</SelectContent>
            </Select>
            <Button variant="outline" onClick={() => { setCurrentTournament(null); setSelectedTournamentId(''); setTournamentName(''); }}><RefreshCw className="mr-2 h-4 w-4" />{t('c.pe.TournamentManagement.20')}</Button>
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button variant="destructive" disabled={!selectedTournamentId || isLoading}>
                  <Trash2 className="mr-2 h-4 w-4" />
                  {t('c.pe.TournamentManagement.21')}
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>{t('c.pe.TournamentManagement.22')}</AlertDialogTitle>
                  <AlertDialogDescription>
                    {t('c.pe.TournamentManagement.23')}
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>{t('cancel')}</AlertDialogCancel>
                  <AlertDialogAction onClick={handleDeleteTournament} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
                    {t('delete')}
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>

          {!currentTournament && (
            <div className="space-y-4 p-4 border rounded-md bg-card animate-in fade-in slide-in-from-top-2">
              <h3 className="font-bold text-lg">{t('c.pe.TournamentManagement.24')}</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="space-y-2">
                  <Label>{t('c.pe.TournamentManagement.25')}</Label>
                  <Input value={tournamentName} onChange={e => setTournamentName(e.target.value)} placeholder={t('c.pe.TournamentManagement.26')} />
                </div>
                <div className="space-y-2">
                  <Label>{t('c.pe.TournamentManagement.27')}</Label>
                  <Select value={selectedSport} onValueChange={v => setSelectedSport(v as any)}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="soccer">{t('c.pe.TournamentManagement.12')}</SelectItem>
                      <SelectItem value="basketball">{t('c.pe.TournamentManagement.13')}</SelectItem>
                      <SelectItem value="volleyball">{t('c.pe.TournamentManagement.14')}</SelectItem>
                      <SelectItem value="baseball">{t('c.pe.TournamentManagement.15')}</SelectItem>
                      <SelectItem value="dodgeball">{t('c.pe.TournamentManagement.16')}</SelectItem>
                      <SelectItem value="etc">{t('ui.abroad_cat.기타')}</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>{t('c.pe.TournamentManagement.28')}</Label>
                  <Select value={tournamentType} onValueChange={v => setTournamentType(v as any)}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="tournament">{t('c.pe.TournamentManagement.29')}</SelectItem>
                      <SelectItem value="league">{t('c.pe.TournamentManagement.30')}</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>{t('c.pe.TournamentManagement.31')}</Label>
                  <Select value={selectedTeamGroupId} onValueChange={setSelectedTeamGroupId}>
                    <SelectTrigger><SelectValue placeholder={t('c.pe.TournamentManagement.32')} /></SelectTrigger>
                    <SelectContent>
                      {allTeamGroups.map(g => <SelectItem key={g.id} value={g.id}>{g.description}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t">
                <Popover>
                  <PopoverTrigger asChild>
                    <Button variant="outline"><CalendarIcon className="mr-2 h-4 w-4" />{tournamentDate ? format(tournamentDate, 'yyyy-MM-dd') : t('c.pe.TournamentManagement.33')}</Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0"><CalendarComponent mode="single" selected={tournamentDate} onSelect={setTournamentDate} initialFocus /></PopoverContent>
                </Popover>
                <Button onClick={handleCreateTournament} disabled={isLoading} className="px-8">{t('c.pe.TournamentManagement.34')}</Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {currentTournament && (
        <Card className="p-6 border-2 border-primary/10 shadow-lg">
          <div className="flex flex-col md:flex-row justify-between items-center mb-8 gap-4">
            <div>
              <Badge variant="outline" className="mb-1">{(sportDisplayMap as Record<string, string>)[currentTournament.sport || 'etc']}</Badge>
              <div className="flex items-center gap-3">
                <h2 className="text-2xl font-black text-primary flex items-center gap-2">
                  <TrophyIcon className="h-6 w-6 text-yellow-500" /> {t('c.pe.TournamentManagement.35', { name: currentTournament.name })}
                </h2>
                <EditTournamentTeamsDialog 
                  tournament={currentTournament} 
                  onUpdate={(updatedTeams) => {
                    if (school) {
                      updateTournament(school, currentTournament.id, { teams: updatedTeams });
                      setCurrentTournament({ ...currentTournament, teams: updatedTeams });
                    }
                  }} 
                />
              </div>
              <p className="text-sm text-muted-foreground font-medium">{t('c.pe.TournamentManagement.36')}</p>
            </div>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={() => window.print()}><Printer className="mr-2 h-4 w-4" />{t('c.pe.TournamentManagement.37')}</Button>
            </div>
          </div>

          {currentTournament.type === 'tournament' && (
            <div className="mb-12 space-y-4">
               <div className="flex items-center gap-2 mb-2">
                 <Swords className="h-5 w-5 text-primary" />
                 <h3 className="font-black text-lg">{t('c.pe.TournamentManagement.38')}</h3>
               </div>
               <TournamentBracket 
                  matches={currentTournament.matches} 
                  teams={currentTournament.teams} 
                  getTeamName={getTeamName} 
               />
            </div>
          )}

          <div className="flex items-center gap-2 mb-6">
            <CalendarIcon className="h-5 w-5 text-primary" />
            <h3 className="font-black text-lg">{t('c.pe.TournamentManagement.39')}</h3>
          </div>
          
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
            {currentTournament.matches.map(m => (
              <Card key={m.id} className={cn(
                "overflow-hidden transition-all border-2",
                m.status === 'completed' ? "bg-muted/30 border-muted" : "border-primary/10 hover:border-primary/30"
              )}>
                <div className="bg-muted/50 p-2 text-[10px] font-black uppercase tracking-widest flex justify-between items-center border-b">
                  <span>{currentTournament.type === 'tournament' ? t('c.pe.TournamentManagement.40', { round: m.round, matchNumber: m.matchNumber }) : t('c.pe.TournamentManagement.41', { matchNumber: m.matchNumber })}</span>
                  {m.status === 'completed' && <Badge className="h-4 text-[8px] bg-green-600">{t('teacher_afterschool.status_closed')}</Badge>}
                </div>
                <CardContent className="p-4 space-y-4">
                  <div className="space-y-3">
                    <div className="flex justify-between items-center gap-2">
                      <span className={cn(
                        "font-bold text-sm truncate flex-1",
                        m.winnerId === m.teamAId ? "text-primary" : "text-foreground/70"
                      )}>{getTeamName(m.teamAId)}</span>
                      <Input 
                        type="number" 
                        className="w-14 h-8 text-center font-black" 
                        value={m.scoresA?.[0] || 0} 
                        onChange={e => handleUpdateMatchScore(m.id, 'A', e.target.value)}
                        disabled={m.status === 'completed'}
                      />
                    </div>
                    <div className="flex items-center justify-center py-1 opacity-20"><Swords className="h-4 w-4" /></div>
                    <div className="flex justify-between items-center gap-2">
                      <span className={cn(
                        "font-bold text-sm truncate flex-1",
                        m.winnerId === m.teamBId ? "text-primary" : "text-foreground/70"
                      )}>{getTeamName(m.teamBId)}</span>
                      <Input 
                        type="number" 
                        className="w-14 h-8 text-center font-black" 
                        value={m.scoresB?.[0] || 0} 
                        onChange={e => handleUpdateMatchScore(m.id, 'B', e.target.value)}
                        disabled={m.status === 'completed'}
                      />
                    </div>
                  </div>

                  <div className="flex gap-2 pt-2 border-t mt-4">
                    {m.status === 'completed' ? (
                      <Button variant="ghost" size="sm" className="flex-1 text-xs" onClick={() => handleResetMatch(m.id)} disabled={isUpdatingMatch}>{t('c.pe.TournamentManagement.42')}</Button>
                    ) : (
                      <Button variant="default" size="sm" className="flex-1 text-xs font-bold" onClick={() => handleCompleteMatch(m.id)} disabled={isUpdatingMatch || !m.teamAId || !m.teamBId}>{t('c.pe.TournamentManagement.43')}</Button>
                    )}
                    <Button variant="outline" size="sm" asChild className="px-2">
                      <Link href={`/teacher/match/${(currentTournament.sport || 'etc').toLowerCase()}/${m.id}`} title={t('c.pe.TournamentManagement.44')}>
                        <FileSpreadsheet className="h-4 w-4" />
                      </Link>
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}

function EditTournamentTeamsDialog({ tournament, onUpdate }: { tournament: Tournament, onUpdate: (updatedTeams: Team[]) => void }) {
  const { t } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);
  const [editedTeams, setEditedTeams] = useState<Team[]>([]);

  useEffect(() => {
    if (isOpen) {
      setEditedTeams(JSON.parse(JSON.stringify(tournament.teams)));
    }
  }, [isOpen, tournament]);

  const handleNameChange = (teamId: string, newName: string) => {
    setEditedTeams(prev => prev.map(t => t.id === teamId ? { ...t, name: newName } : t));
  };

  const handleSave = () => {
    onUpdate(editedTeams);
    setIsOpen(false);
  };

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" className="h-8 gap-1.5 font-bold">
          <Pencil className="h-3.5 w-3.5" />
          {t('c.pe.TournamentManagement.45')}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('c.pe.TournamentManagement.46')}</DialogTitle>
          <DialogDescription>
            {t('c.pe.TournamentManagement.47')}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4 py-4 max-h-[400px] overflow-y-auto pr-2">
          {editedTeams.map((team, idx) => (
            <div key={team.id} className="flex items-center gap-3">
              <Badge variant="secondary" className="shrink-0 w-12 justify-center">{t('c.pe.TournamentManagement.48', { v: idx + 1 })}</Badge>
              <Input 
                value={team.name} 
                onChange={(e) => handleNameChange(team.id, e.target.value)}
                placeholder={t('c.pe.TournamentManagement.49')}
                className="font-bold"
              />
            </div>
          ))}
        </div>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">{t('cancel')}</Button>
          </DialogClose>
          <Button onClick={handleSave} className="gap-2">
            <Save className="h-4 w-4" />
            {t('c.pe.TournamentManagement.50')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
