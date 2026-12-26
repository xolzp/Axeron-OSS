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
}
