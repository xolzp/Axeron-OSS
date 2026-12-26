package com.xolzp.axeron;

import android.os.*;
import android.content.Intent;
import android.webkit.*;
import java.io.File;
import java.nio.file.*;
import java.util.UUID;

/** Non-exported, dedicated process. Never initialize WebView with the normal profile. */
public final class PrivateActivity extends BrowserActivity {
    private static boolean started;
    private static final Binder lifetime=new Binder();

    static Intent session(BrowserActivity a){
        File root=a.getDataDir();
        Intent intent=new Intent(a,PrivateActivity.class).putExtra("lite",a.lite);
        // The parent removes the session only after Chromium releases its files.
        return intent.putExtra("cleanup",new ResultReceiver(null){
            @Override protected void onReceiveResult(int result,Bundle data){
                String suffix=data.getString("suffix","");
                IBinder child=data.getBinder("process");
                if(child==null||!suffix.matches("incognito_[a-f0-9-]{36}"))return;
                IBinder.DeathRecipient cleanup=()->discard(new File(root,"app_webview_"+suffix));
                try{child.linkToDeath(cleanup,0);}
                catch(RemoteException alreadyExited){cleanup.binderDied();}
            }
        });
    }
    @Override public void onCreate(Bundle state){
        if(!started){
            String suffix="incognito_"+UUID.randomUUID();
            WebView.setDataDirectorySuffix(suffix);
            started=true;
            ResultReceiver receiver=getIntent().getParcelableExtra("cleanup");
            if(receiver!=null){
                Bundle data=new Bundle();data.putString("suffix",suffix);data.putBinder("process",lifetime);
                receiver.send(0,data);
            }
            new Thread(()->{
                File[] dirs=getDataDir().listFiles();
                if(dirs!=null)for(File dir:dirs){
                    if(dir.getName().matches("app_webview_incognito_[a-f0-9-]{36}")&&
                       !dir.getName().equals("app_webview_"+suffix))discard(dir);
                }
            },"OldPrivateProfiles").start();
        }
        super.onCreate(state);
    }
    private static void discard(File f){
        if(Files.isSymbolicLink(f.toPath()))return;
        File[] children=f.listFiles();
        if(children!=null)for(File child:children)discard(child);
        f.delete();
    }
    @Override protected void onStop(){
        super.onStop();
        finish();
    }
    @Override protected void onDestroy(){
        if(current!=null&&current.page!=null)current.page.clearCache(true);
        super.onDestroy();
        // End the isolated WebView lifetime, including service workers and in-memory cookies.
        if(isFinishing()&&android.app.Application.getProcessName().equals(getPackageName()+":private"))
            android.os.Process.killProcess(android.os.Process.myPid());
    }
}
