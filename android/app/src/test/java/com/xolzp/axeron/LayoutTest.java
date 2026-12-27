package com.xolzp.axeron;

import static org.junit.Assert.*;
import android.content.Intent;
import android.net.Uri;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.WebView;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.Robolectric;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.annotation.Config;
import org.robolectric.android.controller.ActivityController;

@RunWith(RobolectricTestRunner.class)
@Config(sdk=35)
public class LayoutTest {
    private void checkLayout(boolean tablet,int width,int height){
        try(ActivityController<BrowserActivity> controller=Robolectric.buildActivity(BrowserActivity.class).setup()){
            BrowserActivity a=controller.get();
            assertEquals(tablet,a.wide);
            assertEquals(tablet?0:1,a.root.indexOfChild(a.chrome));
            assertEquals(1,a.tabs.size());
            assertNotNull(a.home);
            a.root.measure(View.MeasureSpec.makeMeasureSpec(width,View.MeasureSpec.EXACTLY),
                           View.MeasureSpec.makeMeasureSpec(height,View.MeasureSpec.EXACTLY));
            a.root.layout(0,0,width,height);
            assertTrue(a.address.getWidth()>=130);
            assertTrue(a.surface.getHeight()>height/2);
            if(tablet)assertEquals(1,a.strip.getChildCount());
            a.newTab("https://example.org/");
            assertEquals(2,a.tabs.size());
            assertEquals("https://example.org/",a.current.url);
            assertTrue(a.surface.getChildAt(0) instanceof WebView);
            assertFalse(a.current.page.getSettings().getAllowFileAccess());
            a.bookmark();
            assertEquals(1,a.saved.size());
            a.close(a.current);
            assertEquals(1,a.tabs.size());
            assertNotNull(a.home);
            assertEquals("1",a.count.getText().toString());
            assertNull(a.link(new Intent(Intent.ACTION_VIEW,Uri.parse("file:///data/local/tmp"))));
            assertEquals("https://example.org",a.link(new Intent(Intent.ACTION_VIEW,Uri.parse("https://example.org"))));
        }
    }
    @Test @Config(qualifiers="w360dp-h800dp-port-mdpi")
    public void phone(){checkLayout(false,360,800);}

    @Test @Config(qualifiers="w1280dp-h800dp-land-mdpi")
    public void tablet(){checkLayout(true,1280,800);}

    @Test public void menusAndBookmarks(){
        try(ActivityController<BrowserActivity> c=Robolectric.buildActivity(BrowserActivity.class).setup()){
            BrowserActivity a=c.get();
            a.menu();assertTrue(a.sheet.dialog.isShowing());
            a.settings();assertTrue(a.sheet.dialog.isShowing());
            a.syncDialog();assertTrue(a.sheet.dialog.isShowing());
            a.tabList();assertTrue(a.sheet.dialog.isShowing());
            a.sheet.dialog.dismiss();
            a.newTab("https://example.org/");a.bookmark();
            a.newTab("https://example.com/");a.bookmark();
            a.moveBookmark("https://example.org/",-1);
            assertEquals("https://example.org/",a.saved.get(0));
            a.library(true);a.editBookmark(a.saved.get(0));
            android.widget.LinearLayout body=a.sheet.body;
            ((android.widget.EditText)body.getChildAt(2)).setText("Example");
            body.getChildAt(4).performClick();
            assertEquals("Example",a.prefs.getString("name:https://example.org/",""));
            a.editBookmark(a.saved.get(0));body=a.sheet.body;
            body.getChildAt(body.getChildCount()-1).performClick();
            assertEquals(1,a.saved.size());
            a.toggleLite();
            for(BrowserActivity.Tab tab:a.tabs)if(tab.page!=null){
                assertFalse(tab.page.getSettings().getJavaScriptEnabled());
                assertFalse(tab.page.getSettings().getLoadsImagesAutomatically());
            }
            a.toggleLite();assertTrue(a.current.page.getSettings().getJavaScriptEnabled());
        }
    }
    @Test public void lockedStart()throws Exception{
        android.content.SharedPreferences prefs=org.robolectric.RuntimeEnvironment.getApplication().getSharedPreferences("axeron",0);
        byte[] salt=new byte[16];
        prefs.edit().putString("pin",java.util.Base64.getEncoder().encodeToString(Pin.derive("125699".toCharArray(),salt)))
            .putString("salt",java.util.Base64.getEncoder().encodeToString(salt)).commit();
        try(ActivityController<BrowserActivity> c=Robolectric.buildActivity(BrowserActivity.class).setup()){
            BrowserActivity a=c.get();assertTrue(a.locked);assertNull(a.current);
            a.onNewIntent(new Intent(Intent.ACTION_VIEW,Uri.parse("https://example.org/")));
            assertNull(a.current);assertTrue(a.sheet.dialog.isShowing());
            android.widget.LinearLayout body=a.sheet.body;
            ((android.widget.EditText)body.getChildAt(2)).setText("125699");
            body.getChildAt(4).performClick();
            for(int i=0;i<100&&a.locked;i++){
                Thread.sleep(40);org.robolectric.Shadows.shadowOf(android.os.Looper.getMainLooper()).idle();
            }
            assertFalse(a.locked);assertEquals("https://example.org/",a.current.url);
            c.pause().stop().restart().start().resume();
            assertTrue(a.locked);assertEquals(View.INVISIBLE,a.root.getVisibility());
        }
    }
    @Test public void invalidPairingCodes(){
        for(String token:new String[]{"https://example.org","8.8.8.8:4321/AAAAAAAAAAAAAAAAAAAAAA",
                "192.168.1.2:80/AAAAAAAAAAAAAAAAAAAAAA","192.168.1.2:4321/abc","127.0.0.1:4321/AAAAAAAAAAAAAAAAAAAAAA"}){
            assertThrows(java.io.IOException.class,()->Nearby.parse(token));
        }
    }
    @Test public void deferredHistorySurvivesPause(){
        android.content.SharedPreferences prefs=org.robolectric.RuntimeEnvironment.getApplication().getSharedPreferences("axeron",0);
        String data="[\"https://example.org/\"]";
        prefs.edit().putString("history",data).commit();
        try(ActivityController<BrowserActivity> c=Robolectric.buildActivity(BrowserActivity.class).setup()){
            BrowserActivity a=c.get();
            assertFalse(a.historyLoaded);a.persist();assertEquals(data,prefs.getString("history",""));
            a.library(false);assertTrue(a.historyLoaded);assertEquals(1,a.history.size());
            a.loadHistory();assertEquals(1,a.history.size());
        }
    }
    @Test public void privateTabs(){
        try(ActivityController<PrivateActivity> c=Robolectric.buildActivity(PrivateActivity.class).setup()){
            PrivateActivity a=c.get();
            a.newTab("https://example.org/");a.bookmark();a.persist();a.syncDialog();
            assertTrue(a.privateMode);assertTrue(a.saved.isEmpty());assertTrue(a.history.isEmpty());
            assertFalse(a.prefs.contains("tabs"));assertNull(a.sheet);
            assertFalse(a.current.page.getSettings().getDomStorageEnabled());
        }
    }
}
