package org.mediathing.probe;
public final class PlaybackProbePolicyTest {
    static int count;
    static void eq(long actual, long expected) { if (actual != expected) throw new AssertionError(actual + " != " + expected); count++; }
    static void refuse(String action,int state,long actions,long pos,long dur) {
        try { PlaybackProbePolicy.plan(action,state,actions,pos,dur); } catch(IllegalArgumentException e) { count++; return; }
        throw new AssertionError("expected refusal: " + action);
    }
    public static void main(String[] args) {
        eq(PlaybackProbePolicy.plan("pause",3,1049466,878517,-1),-1);
        eq(PlaybackProbePolicy.plan("play",2,1049468,882055,-1),-1);
        eq(PlaybackProbePolicy.plan("back10",2,256,25000,-1),15000);
        eq(PlaybackProbePolicy.plan("back10",2,256,5000,-1),0);
        eq(PlaybackProbePolicy.plan("forward10",2,256,25000,-1),35000);
        eq(PlaybackProbePolicy.plan("forward10",2,256,25000,30000),29999);
        refuse("pause",2,2,1000,-1); refuse("play",3,4,1000,-1);
        refuse("pause",3,512,1000,-1); refuse("play",2,512,1000,-1);
        refuse("back10",3,256,1000,-1); refuse("back10",2,0,1000,-1);
        refuse("forward10",2,256,-1,-1); refuse("back10",2,256,0,-1);
        refuse("forward10",2,256,35000,30000); refuse("toggle",2,512,1000,-1);
        System.out.println(count + " playback policy checks passed");
    }
}
