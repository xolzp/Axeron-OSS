package com.xolzp.axeron;

import android.annotation.SuppressLint;
import android.app.*;
import android.content.*;
import android.content.res.Configuration;
import android.graphics.*;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.*;
import android.content.ClipboardManager;
import android.text.InputType;
import android.text.SpannableString;
import android.text.Spanned;
import android.text.TextUtils;
import android.text.style.ForegroundColorSpan;
import android.view.*;
import android.view.inputmethod.*;
import android.webkit.*;
import android.widget.*;
import java.io.ByteArrayInputStream;
import java.util.*;
import org.json.JSONArray;

import static android.view.ViewGroup.LayoutParams.*;

public class BrowserActivity extends Activity {
    static final int BG=0xff101216, PANEL=0xff1a1e24, SOFT=0xff252b32, FG=0xfff5f7f9,
        SUB=0xffa7b3bc, TEAL=0xff61e5ca, ALERT=0xffffb677;
    final ArrayList<Tab> tabs=new ArrayList<>();
    final ArrayList<String> saved=new ArrayList<>(), history=new ArrayList<>();
    static class Tab {
        String url="",title="";
        WebView page;
        int progress=100;
    }
    Tab current;
    SharedPreferences prefs;
    FrameLayout surface;
    LinearLayout root,chrome,strip;
    HorizontalScrollView scroll;
    EditText address;
    TextView count;
    ImageButton star,reload,back,forward;
    ProgressBar progress;
    View home;
    boolean wide,uk,lite,locked;
    final boolean privateMode=this instanceof PrivateActivity;
    Sheet sheet;
    String pending;
    ScannerView scanner;
    boolean pinEnabled(){return !privateMode&&prefs.contains("pin");}
    void unlock(){
        locked=false;root.setVisibility(View.VISIBLE);
        if(current==null)startBrowser();
        else {
            if(pending!=null)newTab(pending);
            if(current.page!=null)current.page.onResume();
        }
        pending=null;
    }
    volatile boolean shield;
    int engine;
    String tr(String ua,String en){return uk?ua:en;}
    int dp(int px){return Math.round(px*getResources().getDisplayMetrics().density);}
    LinearLayout box(boolean vertical){
        LinearLayout l=new LinearLayout(this);
        l.setOrientation(vertical?LinearLayout.VERTICAL:LinearLayout.HORIZONTAL);
        l.setGravity(Gravity.CENTER_VERTICAL);return l;
    }
    GradientDrawable shape(int color,int radius){
        GradientDrawable b=new GradientDrawable();b.setColor(color);b.setCornerRadius(dp(radius));return b;
    }
    TextView label(String s,int size,int color){
        TextView v=new TextView(this);v.setText(s);v.setTextColor(color);v.setTextSize(size);
        v.setGravity(Gravity.CENTER_VERTICAL);v.setSingleLine(true);v.setEllipsize(TextUtils.TruncateAt.END);return v;
    }
    LinearLayout.LayoutParams flex(int height){return new LinearLayout.LayoutParams(0,dp(height),1);}
    ImageButton icon(int id,String hint,Runnable f){
        ImageButton b=new ImageButton(this);b.setImageResource(id);b.setContentDescription(hint);
        b.setColorFilter(FG);b.setBackgroundResource(android.R.drawable.list_selector_background);
        b.setOnClickListener(v->f.run());b.setLayoutParams(new LinearLayout.LayoutParams(dp(48),dp(48)));
        return b;
    }
    void toast(String text){Toast.makeText(this,text,Toast.LENGTH_SHORT).show();}
    void blur(){
        address.clearFocus();surface.requestFocus();
        getSystemService(InputMethodManager.class).hideSoftInputFromWindow(address.getWindowToken(),0);
    }
    void editAddress(){
        address.requestFocus();address.setText(current.url);address.selectAll();
        address.post(()->getSystemService(InputMethodManager.class).showSoftInput(address,InputMethodManager.SHOW_IMPLICIT));
    }
    @Override public void onCreate(Bundle state){
        super.onCreate(state);
        uk=Locale.getDefault().getLanguage().equals("uk");
        prefs=getSharedPreferences(privateMode?"private_settings":"axeron",MODE_PRIVATE);
        lite=privateMode?getIntent().getBooleanExtra("lite",false):prefs.getBoolean("lite",false);
        if(privateMode||pinEnabled())getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        pending=state==null?link(getIntent()):null;
        root=box(true);root.setBackgroundColor(BG);
        root.setFocusableInTouchMode(true);
        if(Build.VERSION.SDK_INT>=30)insets();
        setContentView(root);
        if(Build.VERSION.SDK_INT>=33)registerBack();
        locked=pinEnabled();
        if(locked)root.setVisibility(View.INVISIBLE);else unlock();
    }
    void startBrowser(){
        shield=prefs.getBoolean("shield",true);engine=prefs.getInt("engine",0);
        if(engine<0||engine>=BrowserRules.ENGINES.length)engine=0;
        if(!privateMode){read("saved",saved);}
        layout();
        ArrayList<String> restored=new ArrayList<>();if(!privateMode)read("tabs",restored);
        for(String link:restored)if(tabs.size()<40){
            Tab tab=new Tab();tab.url=link;tabs.add(tab);
        }
        if(pending!=null&&tabs.size()<40)newTab(pending);
        else if(tabs.isEmpty())newTab("");
        else select(tabs.get(Math.max(0,Math.min(tabs.size()-1,prefs.getInt("selected",0)))));
    }
    @android.annotation.TargetApi(30) void insets(){
        getWindow().setDecorFitsSystemWindows(false);
        root.setOnApplyWindowInsetsListener((v,i)->{
            Insets a=i.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.displayCutout()|WindowInsets.Type.ime());
            v.setPadding(a.left,a.top,a.right,a.bottom);return i;
        });
    }
    @android.annotation.TargetApi(33) void registerBack(){
        getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
            android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT,this::goBack);
    }
    String link(Intent intent){
        String url=intent.getDataString();
        return Intent.ACTION_VIEW.equals(intent.getAction())&&BrowserRules.web(url)?url:null;
    }
    @Override protected void onNewIntent(Intent intent){
        super.onNewIntent(intent);
        String url=link(intent);if(url!=null){if(locked)pending=url;else newTab(url);}
    }
    @Override public void onConfigurationChanged(Configuration cfg){
        super.onConfigurationChanged(cfg);
        if(current!=null&&wide!=(cfg.screenWidthDp>=700)){
            if(surface!=null)surface.removeAllViews();
            root.removeAllViews();layout();select(current);
        }
    }
    void layout(){
        wide=getResources().getConfiguration().screenWidthDp>=700;
        surface=new FrameLayout(this);surface.setFocusableInTouchMode(true);
        chrome=box(true);chrome.setBackgroundColor(privateMode?0xff34294c:PANEL);
        LinearLayout nav=box(false),bar=box(false);
        bar.setPadding(dp(4),dp(4),dp(4),dp(4));
        back=icon(R.drawable.ic_back,tr("Назад","Back"),this::goBack);
        forward=icon(R.drawable.ic_forward,tr("Уперед","Forward"),()->{if(current.page!=null)current.page.goForward();});
        ImageButton start=icon(R.drawable.ic_home,tr("Головна","Home"),()->{
            if(!current.url.isEmpty())newTab("");else editAddress();
        });
        star=icon(R.drawable.ic_star,tr("Закладка","Bookmark"),this::bookmark);
        if(privateMode)star.setVisibility(View.GONE);
        ImageButton menu=icon(R.drawable.ic_more,tr("Меню","Menu"),this::menu);
        count=label("",15,FG);count.setGravity(Gravity.CENTER);
        count.setContentDescription(tr("Вкладки","Tabs"));count.setOnClickListener(v->tabList());
        count.setOnLongClickListener(v->{newTab("");return true;});
        GradientDrawable outline=shape(PANEL,12);outline.setStroke(dp(1),SUB);count.setBackground(outline);
        if(wide){
            scroll=new HorizontalScrollView(this);strip=box(false);scroll.addView(strip);
            LinearLayout row=box(false);row.addView(scroll,flex(48));
            row.addView(icon(R.drawable.ic_add,tr("Нова вкладка","New tab"),()->newTab("")));
            chrome.addView(row,MATCH_PARENT,dp(48));
            bar.addView(back);bar.addView(forward);bar.addView(start);
        }
        LinearLayout field=box(false);field.setBackground(shape(SOFT,26));
        ImageButton protection=icon(R.drawable.ic_shield,"Axeron Shield",this::shieldMenu);
        protection.setColorFilter(shield?TEAL:SUB);field.addView(protection);
        address=new EditText(this);
        address.setHint(tr("Пошук або адреса","Search or enter address"));
        address.setHintTextColor(SUB);address.setTextColor(FG);address.setTextSize(16);
        address.setBackgroundColor(Color.TRANSPARENT);address.setSingleLine();
        address.setInputType(InputType.TYPE_CLASS_TEXT|InputType.TYPE_TEXT_VARIATION_URI|InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS);
        address.setImeOptions(EditorInfo.IME_ACTION_GO|EditorInfo.IME_FLAG_NO_EXTRACT_UI);
        address.setSelectAllOnFocus(true);
        address.setOnFocusChangeListener((v,focus)->{
            if(current!=null&&focus){address.setText(current.url);address.selectAll();}
            else refresh();
        });
        address.setOnEditorActionListener((v,action,event)->{
            if(event!=null&&event.getAction()!=KeyEvent.ACTION_DOWN)return true;
            String url=BrowserRules.resolve(address.getText().toString(),engine);
            if(url!=null){blur();navigate(current,url);}
            else toast(tr("Введіть запит або вебадресу","Enter a query or a web address"));
            return true;
        });
        field.addView(address,flex(48));
        reload=icon(R.drawable.ic_reload,tr("Оновити","Reload"),()->{
            if(current.page==null){editAddress();return;}
            if(current.progress<100)current.page.stopLoading();else current.page.reload();
        });
        field.addView(reload);bar.addView(field,flex(48));
        progress=new ProgressBar(this,null,android.R.attr.progressBarStyleHorizontal);
        progress.setMax(100);
        if(wide){
            bar.addView(star);bar.addView(count,dp(42),dp(40));bar.addView(menu);
            chrome.addView(bar);chrome.addView(progress,MATCH_PARENT,dp(3));root.addView(chrome);
        }
        root.addView(surface,new LinearLayout.LayoutParams(MATCH_PARENT,0,1));
        if(!wide){
            chrome.addView(progress,MATCH_PARENT,dp(3));chrome.addView(bar);
            for(View v:new View[]{back,forward,start,star,count,menu})nav.addView(v,flex(48));
            chrome.addView(nav);root.addView(chrome);
        }
        surface.requestFocus();
        shieldButton=protection;
    }
    ImageButton shieldButton;
    void newTab(String url){
        if(tabs.size()>=40){toast(tr("Закрийте одну з 40 вкладок","Close one of the 40 tabs first"));return;}
        Tab t=new Tab();t.url=url;tabs.add(t);select(t);
    }
    void select(Tab t){
        if(!tabs.contains(t))return;
        blur();
        if(current!=null&&current.page!=null&&current!=t)current.page.onPause();
        current=t;surface.removeAllViews();home=null;
        if(t.page!=null){surface.addView(t.page);t.page.onResume();}
        else if(t.url.isEmpty())showHome();
        else navigate(t,t.url);
        refresh();drawTabs();
        if(!lite){surface.setAlpha(.75f);surface.animate().alpha(1).setDuration(165).start();}
    }
    void close(Tab t){
        int index=tabs.indexOf(t);if(index<0)return;
        tabs.remove(t);
        if(t.page!=null){
            if(current==t)surface.removeAllViews();
            t.page.stopLoading();t.page.destroy();t.page=null;
        }
        if(tabs.isEmpty()&&privateMode){current=null;finish();return;}
        if(tabs.isEmpty())newTab("");
        else if(current==t)select(tabs.get(Math.min(index,tabs.size()-1)));
        else{drawTabs();refresh();}
    }
    String title(Tab t){
        if(!t.title.trim().isEmpty())return t.title;
        if(t.url.isEmpty())return tr("Нова вкладка","New tab");
        return host(t.url);
    }
    String host(String u){
        String h=Uri.parse(u).getHost();return h==null?u:h;
    }
    void updateTitle(Tab t){
        if(!wide)return;
        int i=tabs.indexOf(t);
        if(i<0||i>=strip.getChildCount())return;
        LinearLayout row=(LinearLayout)strip.getChildAt(i);
        ((TextView)row.getChildAt(0)).setText(title(t));
    }
    void drawTabs(){
        if(!wide)return;
        strip.removeAllViews();
        for(Tab t:tabs){
            LinearLayout item=box(false);
            item.setBackground(shape(t==current?SOFT:PANEL,14));
            TextView name=label(title(t),14,t==current?TEAL:SUB);
            name.setPadding(dp(14),0,0,0);name.setOnClickListener(v->select(t));
            item.addView(name,flex(46));item.addView(icon(R.drawable.ic_close,tr("Закрити","Close"),()->close(t)));
            strip.addView(item,dp(192),dp(46));
            if(t==current)scroll.post(()->scroll.scrollTo(Math.max(0,item.getRight()-scroll.getWidth()),0));
        }
    }
    void refresh(){
        if(current==null||address==null)return;
        Tab t=current;
        if(!address.hasFocus()&&!current.url.contentEquals(address.getText())){
            String text=t.url;
            if(text.regionMatches(true,0,"http://",0,7)){
                SpannableString marked=new SpannableString(text);
                marked.setSpan(new ForegroundColorSpan(ALERT),0,7,Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
                address.setText(marked);
            }else address.setText(text);
            address.setSelection(0);
        }
        count.setText(Integer.toString(tabs.size()));
        shieldButton.setColorFilter(shield?TEAL:SUB);
        star.setColorFilter(saved.contains(t.url)?TEAL:FG);
        back.setAlpha(t.page!=null?1f:.45f);
        forward.setEnabled(t.page!=null&&t.page.canGoForward());
        forward.setAlpha(forward.isEnabled()?1f:.35f);
        progress.setVisibility(t.progress<100?View.VISIBLE:View.INVISIBLE);
        progress.setProgress(t.progress);
        reload.setImageResource(t.progress<100?R.drawable.ic_close:t.page==null?R.drawable.ic_search:R.drawable.ic_reload);
        reload.setContentDescription(t.progress<100?tr("Зупинити","Stop"):t.page==null?tr("Пошук","Search"):tr("Оновити","Reload"));
    }
    @SuppressLint("SetJavaScriptEnabled")
    WebView browser(Tab t){
        WebView w=new WebView(this);
        WebSettings s=w.getSettings();
        optimize(s);s.setDomStorageEnabled(!privateMode);
        if(privateMode){s.setCacheMode(WebSettings.LOAD_NO_CACHE);w.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_NO_EXCLUDE_DESCENDANTS);}
        s.setAllowFileAccess(false);s.setAllowContentAccess(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        s.setJavaScriptCanOpenWindowsAutomatically(false);
        s.setSupportZoom(true);s.setBuiltInZoomControls(true);s.setDisplayZoomControls(false);
        s.setUseWideViewPort(true);s.setLoadWithOverviewMode(true);
        s.setSafeBrowsingEnabled(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(w,false);
        w.setWebViewClient(new WebViewClient(){
            @Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest request){
                return !BrowserRules.web(request.getUrl().toString());
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView v,WebResourceRequest r){
                if(shield&&!r.isForMainFrame()&&BrowserRules.blocked(r.getUrl().getHost()))
                    return new WebResourceResponse("text/plain","UTF-8",new ByteArrayInputStream(new byte[0]));
                return null;
            }
            @Override public void onPageStarted(WebView v,String u,Bitmap b){
                if(v!=t.page)return;
                if(BrowserRules.web(u))t.url=u;
                t.title="";t.progress=5;if(t==current)refresh();updateTitle(t);
            }
            @Override public void doUpdateVisitedHistory(WebView v,String u,boolean reload){
                if(v==t.page&&BrowserRules.web(u)){t.url=u;if(current==t)refresh();}
            }
            @Override public void onPageFinished(WebView v,String url){
                if(v!=t.page)return;
                String actual=v.getUrl();
                if(BrowserRules.web(actual)){
                    t.url=actual;
                    if(!privateMode){loadHistory();history.remove(actual);history.add(0,actual);
                    if(history.size()>200)history.remove(history.size()-1);}
                }
                t.progress=100;if(t==current)refresh();updateTitle(t);
            }
            @Override public boolean onRenderProcessGone(WebView v,RenderProcessGoneDetail detail){
                if(v==t.page){
                    if(t==current)surface.removeAllViews();
                    t.page=null;t.progress=100;v.destroy();
                    if(t==current){
                        TextView retry=label(tr("Сторінка закрилася. Спробувати ще","Page closed. Tap to retry"),17,TEAL);
                        retry.setGravity(Gravity.CENTER);retry.setOnClickListener(x->select(t));
                        surface.addView(retry);refresh();
                    }
                }
                return true;
            }
        });
        w.setWebChromeClient(new WebChromeClient(){
            @Override public void onProgressChanged(WebView v,int n){
                if(v!=t.page||n==t.progress)return;
                boolean transition=(t.progress<100)!=(n<100);
                t.progress=n;
                if(t==current){
                    if(transition)refresh();
                    else progress.setProgress(n);
                }
            }
            @Override public void onReceivedIcon(WebView v,Bitmap b){
                if(!privateMode&&!lite&&v==t.page&&b!=null&&BrowserRules.web(v.getUrl())){
                    String h=host(v.getUrl());
                    icons.put(h,Bitmap.createScaledBitmap(b,48,48,true));
                    if(saved.contains(v.getUrl()))saveIcon(h);
                }
            }
            @Override public void onReceivedTitle(WebView v,String name){
                if(v==t.page&&name!=null&&!name.equals(t.title)){
                    t.title=name.substring(0,Math.min(150,name.length()));
                    updateTitle(t);
                }
            }
        });
        w.setDownloadListener((url,agent,header,mime,length)->{
            if(!privateMode&&!locked&&current==t&&w==t.page&&BrowserRules.web(url))download(url,agent,header,mime);
        });
        w.setOnLongClickListener(v->{
            WebView.HitTestResult hit=w.getHitTestResult();
            String u=hit.getExtra();
            if(!BrowserRules.web(u))return false;
            new Sheet(this).setTitle(host(u)).setItems(new String[]{
                tr("Відкрити в новій вкладці","Open in new tab"),tr("Копіювати посилання","Copy link")},
                (d,n)->{if(n==0)newTab(u);else getSystemService(ClipboardManager.class).setPrimaryClip(ClipData.newPlainText("URL",u));}).show();
            return true;
        });
        return w;
    }
    void navigate(Tab t,String url){
        if(!BrowserRules.web(url))return;
        t.url=url;
        if(t.page==null){
            t.page=browser(t);home=null;surface.removeAllViews();surface.addView(t.page);
        }
        t.page.requestFocus();t.page.loadUrl(url);refresh();drawTabs();
    }
    void download(String url,String agent,String header,String mime){
        String name=URLUtil.guessFileName(url,header,mime).replaceAll("[^\\p{L}\\p{N}._ -]","_");
        if(name.isEmpty()||name.startsWith(".")||name.length()>150)name="Axeron-"+System.currentTimeMillis()+".bin";
        final String file=name;
        new Sheet(this).setTitle(tr("Завантажити файл?","Download file?"))
            .setMessage(file+"\n"+host(url)).setNegativeButton(android.R.string.cancel,null)
            .setPositiveButton(tr("Завантажити","Download"),(d,i)->{
                try{
                    DownloadManager.Request r=new DownloadManager.Request(Uri.parse(url));
                    if(agent!=null)r.addRequestHeader("User-Agent",agent);
                    r.setTitle(file).setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
                    if(Build.VERSION.SDK_INT>=29)r.setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS,file);
                    else r.setDestinationInExternalFilesDir(this,Environment.DIRECTORY_DOWNLOADS,file);
                    getSystemService(DownloadManager.class).enqueue(r);
                    toast(tr("Завантаження розпочато","Download started"));
                }catch(Exception e){toast(tr("Не вдалося завантажити","Download unavailable"));}
            }).show();
    }
    TextView pill(String caption,int glyph,Runnable action){
        TextView item=label(caption,13,FG);
        item.setGravity(Gravity.CENTER);item.setBackground(shape(0xcc192831,18));
        item.setCompoundDrawablesWithIntrinsicBounds(glyph,0,0,0);
        item.setCompoundDrawablePadding(dp(6));item.setPadding(dp(12),0,dp(10),0);
        item.setOnClickListener(v->action.run());
        return item;
    }
    void showHome(){
        ScrollView view=new ScrollView(this);view.setFillViewport(true);if(!lite&&!privateMode)view.setBackground(new Horizon());home=view;
        LinearLayout wrap=box(true);wrap.setGravity(Gravity.CENTER);
        wrap.setPadding(dp(20),dp(22),dp(20),dp(22));
        LinearLayout body=box(true);body.setGravity(Gravity.CENTER_HORIZONTAL);
        LinearLayout brand=box(false);brand.setGravity(Gravity.CENTER);
        ImageView mark=new ImageView(this);mark.setImageResource(R.drawable.mark);
        brand.addView(mark,dp(50),dp(50));
        TextView heading=label(privateMode?tr(" Інкогніто"," Incognito"):" Axeron",privateMode?28:36,privateMode?0xffcbb8ff:FG);heading.setTypeface(Typeface.DEFAULT_BOLD);
        heading.setLetterSpacing(-.04f);brand.addView(heading);
        body.addView(brand,MATCH_PARENT,dp(80));
        TextView search=label(tr("Пошук у ","Search with ")+BrowserRules.ENGINES[engine],16,FG);
        GradientDrawable capsule=shape(0xf51b2832,22);
        capsule.setStroke(dp(1),0x8859ccb9);
        search.setBackground(capsule);search.setElevation(dp(4));search.setPadding(dp(20),0,dp(16),0);
        search.setCompoundDrawablesWithIntrinsicBounds(R.drawable.ic_search,0,R.drawable.ic_forward,0);
        search.setCompoundDrawablePadding(dp(14));search.setOnClickListener(v->editAddress());
        LinearLayout.LayoutParams sp=new LinearLayout.LayoutParams(MATCH_PARENT,dp(60));
        sp.setMargins(0,dp(14),0,dp(26));body.addView(search,sp);
        if(privateMode){
            TextView info=label(tr("Окремий сеанс без історії, синхронізації та завантажень. Згортання закриє всі приватні вкладки. Сайти й мережа можуть бачити ваші запити.",
                "Separate session without history, sync or downloads. Leaving the app closes private tabs. Sites and networks can still see your requests."),15,SUB);
            info.setSingleLine(false);info.setGravity(Gravity.CENTER);info.setEllipsize(null);body.addView(info);
            body.addView(pill(tr("Вийти","Exit"),R.drawable.ic_close,this::finish),MATCH_PARENT,dp(52));
        }else{
        int columns=wide?6:4;
        ArrayList<String> links=new ArrayList<>(saved.subList(0,Math.min(saved.size(),columns*2)));
        int[] tint={0xff6de8cb,0xffa6c6ff,0xffffcf90,0xffccb7ff,0xff80dcfa,0xffffb5b8};
        for(String link:new String[]{"https://www.youtube.com/","https://www.wikipedia.org/","https://github.com/","https://xolzp.github.io/Axeron-OSS/"})
            if(!links.contains(link)&&!prefs.getBoolean("hide:"+link,false))links.add(link);
        for(int i=0;i<Math.min(columns*2,links.size());i+=columns){
            LinearLayout row=box(false);
            for(int k=0;k<columns;k++){
                LinearLayout tile=box(true);tile.setGravity(Gravity.CENTER);
                row.addView(tile,flex(88));
                if(i+k>=links.size())continue;
                String url=links.get(i+k),h=host(url).replaceFirst("^www[.]","");
                String name=h.equals("xolzp.github.io")?"Axeron":h.split("[.]",2)[0];
                if(name.isEmpty())name=h;
                ImageView letter=siteIcon(url);
                GradientDrawable chip=shape(0xee1a2732,17);
                chip.setStroke(dp(1),(tint[(i+k)%tint.length]&0x00ffffff)|0x45000000);
                letter.setBackground(chip);
                tile.addView(letter,dp(48),dp(48));
                TextView caption=label(prefs.getString("name:"+url,name.substring(0,1).toUpperCase(Locale.ROOT)+name.substring(1)),12,SUB);
                caption.setGravity(Gravity.CENTER);tile.addView(caption,MATCH_PARENT,dp(30));
                tile.setOnLongClickListener(v->{if(saved.contains(url))editBookmark(url);else shortcut(url);return true;});
                tile.setContentDescription(h);tile.setOnClickListener(v->navigate(current,url));
            }
            body.addView(row,MATCH_PARENT,dp(88));
        }
        LinearLayout shortcuts=box(false);
        shortcuts.addView(pill(tr("Закладки","Bookmarks"),R.drawable.ic_star,()->library(true)),flex(48));
        shortcuts.addView(new View(this),dp(10),1);
        shortcuts.addView(pill("Axeron Sync",R.drawable.ic_sync,this::syncDialog),flex(48));
        LinearLayout.LayoutParams quick=new LinearLayout.LayoutParams(MATCH_PARENT,dp(48));
        quick.topMargin=dp(20);body.addView(shortcuts,quick);
        }
        TextView badge=label(shield?tr("Axeron Shield увімкнено","Axeron Shield is on"):tr("Захист вимкнено","Shield is off"),13,shield?TEAL:SUB);
        badge.setGravity(Gravity.CENTER);badge.setOnClickListener(v->shieldMenu());
        body.addView(badge,MATCH_PARENT,dp(56));
        wrap.addView(body,wide?dp(560):MATCH_PARENT,WRAP_CONTENT);
        view.addView(wrap,MATCH_PARENT,WRAP_CONTENT);surface.addView(view);
    }

    final android.util.LruCache<String,Bitmap> icons=new android.util.LruCache<>(80);
    void saveIcon(String h){
        Bitmap bitmap=icons.get(h);if(bitmap==null)return;
        java.io.ByteArrayOutputStream bytes=new java.io.ByteArrayOutputStream();
        bitmap.compress(Bitmap.CompressFormat.PNG,100,bytes);
        prefs.edit().putString("icon:"+h,Base64.getEncoder().encodeToString(bytes.toByteArray())).apply();
    }
    ImageView siteIcon(String url){
        String h=host(url);
        ImageView img=new ImageView(this);
        img.setPadding(dp(10),dp(10),dp(10),dp(10));
        Bitmap b=icons.get(h);
        if(!privateMode&&!lite&&b==null){
            String raw=prefs.getString("icon:"+h,null);
            if(raw!=null){
                byte[] bytes=Base64.getDecoder().decode(raw);
                b=BitmapFactory.decodeByteArray(bytes,0,bytes.length);
                if(b!=null)icons.put(h,b);
            }
        }
        if(b!=null&&!lite)img.setImageBitmap(b);
        else img.setImageResource(url.isEmpty()||h.equals("xolzp.github.io")?R.drawable.mark:
            h.equals("www.youtube.com")?R.drawable.ic_play:h.equals("www.wikipedia.org")?R.drawable.ic_book:
            h.equals("github.com")?R.drawable.ic_code:R.drawable.ic_globe);
        return img;
    }
    void changed(){
        persist();refresh();if(home!=null)select(current);
    }
    void shortcut(String url){
        new Sheet(this).setTitle(host(url))
            .action(tr("Додати до закладок","Add bookmark"),R.drawable.ic_star,()->{saved.add(0,url);changed();editBookmark(url);})
            .action(tr("Сховати","Hide"),R.drawable.ic_close,()->{prefs.edit().putBoolean("hide:"+url,true).apply();changed();}).show();
    }
    void bookmark(){
        if(privateMode)return;
        String u=current.url;
        if(u.isEmpty()){library(true);return;}
        if(saved.contains(u)){editBookmark(u);return;}
        saved.add(0,u);saveIcon(host(u));changed();toast(tr("Закладку збережено","Bookmark saved"));
    }
    void forget(String url){
        SharedPreferences.Editor e=prefs.edit().remove("name:"+url);
        if(host(url).matches("www[.]youtube[.]com|www[.]wikipedia[.]org|github[.]com|xolzp[.]github[.]io"))
            e.putBoolean("hide:"+url,true);
        boolean keep=false;for(String other:saved)if(host(url).equals(host(other)))keep=true;
        if(!keep)e.remove("icon:"+host(url));
        e.apply();
    }
    void moveBookmark(String u,int delta){
        int i=saved.indexOf(u);
        if(i>=0&&i+delta>=0&&i+delta<saved.size()){Collections.swap(saved,i,i+delta);changed();}
    }
    void editBookmark(String u){
        int pos=saved.indexOf(u);if(pos<0)return;
        EditText name=new EditText(this),url=new EditText(this);
        name.setHint(tr("Назва","Name"));name.setSingleLine();name.setText(prefs.getString("name:"+u,host(u)));
        url.setInputType(InputType.TYPE_CLASS_TEXT|InputType.TYPE_TEXT_VARIATION_URI);
        url.setSingleLine();url.setText(u);
        Sheet m=new Sheet(this).setTitle(tr("Закладка","Bookmark")+"   "+(pos+1)+" / "+saved.size()).setView(name).setView(url);
        TextView save=m.button(tr("Зберегти","Save"),0,true,()->{});
        save.setOnClickListener(v->{
            String next=url.getText().toString().trim(),caption=name.getText().toString().trim();
            if(next.length()>4096||!BrowserRules.web(next)||(!next.equals(u)&&saved.contains(next))){
                url.setError(tr("Перевірте адресу або дублікати","Invalid or duplicate address"));return;
            }
            saved.set(saved.indexOf(u),next);
            if(!u.equals(next))forget(u);
            prefs.edit().putString("name:"+next,caption.isEmpty()?host(next):caption).apply();
            m.dialog.dismiss();changed();library(true);
        });m.setView(save);
        if(pos>0)m.action(tr("↑   Вище","↑   Move up"),0,()->{moveBookmark(u,-1);library(true);});
        if(pos+1<saved.size())m.action(tr("↓   Нижче","↓   Move down"),0,()->{moveBookmark(u,1);library(true);});
        m.action(tr("Видалити","Delete"),R.drawable.ic_close,()->{
            saved.remove(u);forget(u);changed();if(!saved.isEmpty())library(true);
        }).show();
    }
    LinearLayout card(String url,String name,String detail,boolean selected){
        LinearLayout row=box(false),text=box(true);
        row.setPadding(dp(6),dp(8),dp(4),dp(8));
        GradientDrawable bg=shape(selected?0xff1b393c:0xff232e3b,18);
        if(selected)bg.setStroke(dp(1),TEAL);
        row.setBackground(bg);row.addView(siteIcon(url),dp(46),dp(46));
        TextView line=label(name,16,selected?TEAL:FG);line.setTypeface(Typeface.DEFAULT_BOLD);
        text.addView(line);text.addView(label(detail,12,SUB));row.addView(text,flex(52));return row;
    }
    void library(boolean bookmarks){
        if(privateMode)return;
        if(!bookmarks)loadHistory();
        ArrayList<String> entries=bookmarks?saved:history;
        Sheet m=new Sheet(this).setTitle((bookmarks?tr("Закладки","Bookmarks"):tr("Історія","History"))+"  ·  "+entries.size());
        if(entries.isEmpty())m.setMessage(tr("Поки порожньо","Empty"));
        // Render in batches to bound layout cost for large synced libraries.
        showEntries(m,new ArrayList<>(entries),bookmarks,0);
        m.show();
    }
    void showEntries(Sheet m,ArrayList<String> entries,boolean marks,int start){
        int end=Math.min(entries.size(),start+24);
        for(String url:entries.subList(start,end)){
            LinearLayout row=card(url,marks?prefs.getString("name:"+url,host(url)):host(url),url,false);
            row.setOnClickListener(v->{m.dialog.dismiss();blur();navigate(current,url);});
            row.addView(icon(marks?R.drawable.ic_edit:R.drawable.ic_close,marks?tr("Редагувати","Edit"):tr("Видалити","Delete"),()->{
                m.dialog.dismiss();
                if(marks)editBookmark(url);else{history.remove(url);persist();library(false);}
            }));
            m.setView(row);
        }
        if(end<entries.size()){
            TextView more=m.button(tr("Показати ще","Show more"),0,false,()->{});
            more.setOnClickListener(v->{m.body.removeView(v);showEntries(m,entries,marks,end);});m.setView(more);
        }
    }
    void tabList(){
        blur();
        Sheet m=new Sheet(this).setTitle((privateMode?tr("Інкогніто","Incognito"):tr("Вкладки","Tabs"))+"  ·  "+tabs.size())
            .setPositiveButton(tr("＋   Нова вкладка","＋   New tab"),(d,n)->newTab(""));
        for(Tab t:tabs){
            String detail=t.url.isEmpty()?"Axeron":host(t.url);
            LinearLayout row=card(t.url,title(t),t==current?tr("Активна  ·  ","Active  ·  ")+detail:detail,t==current);
            row.setOnClickListener(v->{m.dialog.dismiss();select(t);});
            row.addView(icon(R.drawable.ic_close,tr("Закрити ","Close ")+title(t),()->{
                m.dialog.dismiss();close(t);if(!isFinishing())tabList();
            }));
            m.setView(row);
        }
        m.show();
    }
    void shieldMenu(){
        new Sheet(this).setTitle("Axeron Shield")
            .setMessage(tr("Блокує запити до 25 рекламних та аналітичних доменів і їхніх піддоменів. Налаштування діє для всіх вкладок із наступного запиту.",
                "Blocks requests to 25 advertising and analytics domains and their subdomains. Applies to all tabs starting with the next request."))
            .setPositiveButton(shield?tr("Вимкнути","Disable"):tr("Увімкнути","Enable"),(d,i)->{
                shield=!shield;prefs.edit().putBoolean("shield",shield).apply();refresh();if(home!=null)select(current);
            }).setNegativeButton(android.R.string.cancel,null).show();
    }
    void clear(){
        boolean[] choices={true,false,false,false};
        new Sheet(this).setTitle(tr("Очистити дані","Clear browsing data"))
            .setMultiChoiceItems(new String[]{tr("Історія Axeron","Axeron history"),tr("Кеш сторінок","Page cache"),
                tr("Cookies (вихід з акаунтів)","Cookies (signs you out)"),tr("Сховища сайтів WebStorage","Site WebStorage")},choices,
                (d,i,on)->choices[i]=on)
            .setPositiveButton(tr("Очистити","Clear"),(d,n)->{
                if(choices[0]){historyLoaded=true;history.clear();for(Tab t:tabs)if(t.page!=null)t.page.clearHistory();persist();}
                if(choices[1]){
                    WebView w=current.page!=null?current.page:new WebView(this);
                    w.clearCache(true);if(current.page==null)w.destroy();
                }
                if(choices[2])CookieManager.getInstance().removeAllCookies(ok->CookieManager.getInstance().flush());
                if(choices[3])WebStorage.getInstance().deleteAllData();
            }).setNegativeButton(android.R.string.cancel,null).show();
    }
    final ArrayList<String> windowsTabs=new ArrayList<>();
    boolean syncing;
    void scan(){
        if(checkSelfPermission(android.Manifest.permission.CAMERA)!=android.content.pm.PackageManager.PERMISSION_GRANTED){
            requestPermissions(new String[]{android.Manifest.permission.CAMERA},81);return;
        }
        Sheet m=new Sheet(this).setTitle("Axeron Sync");
        scanner=new ScannerView(this,m);scanner.setMinimumHeight(dp(265));
        m.setMessage(tr("Наведіть камеру на QR-код свого ПК","Point at the QR on your PC")).setView(scanner)
            .action(tr("Ввести код вручну","Enter manually"),0,this::syncDialog).show();
    }
    void manual(){
        toast(tr("Камера недоступна. Введіть код вручну.","Camera unavailable. Enter code manually."));
        syncDialog();
    }
    @Override public void onRequestPermissionsResult(int request,String[] permissions,int[] grants){
        super.onRequestPermissionsResult(request,permissions,grants);
        if(request==81&&!locked&&!privateMode){
            if(grants.length>0&&grants[0]==android.content.pm.PackageManager.PERMISSION_GRANTED)scan();else manual();
        }
    }
    void syncDialog(){syncDialog("");}
    void syncDialog(String scanned){
        if(privateMode||locked)return;
        if(syncing){toast(tr("Синхронізація триває","Sync in progress"));return;}
        EditText code=new EditText(this);
        code.setSingleLine();code.setHint(tr("IP:порт/код","IP:port/code"));
        code.setInputType(InputType.TYPE_CLASS_TEXT|InputType.TYPE_TEXT_VARIATION_VISIBLE_PASSWORD|InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS);
        code.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_NO);
        code.setSaveEnabled(false);code.setText(scanned);code.setSelection(0);
        LinearLayout form=box(true);form.setPadding(dp(22),dp(8),dp(22),dp(8));form.addView(code,MATCH_PARENT,dp(54));
        Sheet prompt=new Sheet(this).setTitle("Axeron Sync")
            .setMessage(tr("На ПК відкрийте ☰ → Axeron Sync. Скануйте QR або введіть код ПК у тій самій довіреній мережі Wi-Fi. Буде об’єднано закладки й передано повні адреси звичайних вкладок. Видалення не синхронізуються.",
                 "Open ☰ → Axeron Sync on Windows on the same trusted Wi-Fi. Scan the QR or enter the code. Both devices merge bookmarks and share full tab URLs. Deletions stay local."))
            .action(tr("Сканувати QR-код","Scan QR code"),R.drawable.ic_scan,this::scan)
            .setView(form)
            .setPositiveButton(tr("З’єднати","Connect"),(d,i)->sync(code.getText().toString()))
            .setNegativeButton(android.R.string.cancel,null);
        if(!windowsTabs.isEmpty())prompt.setNeutralButton("Windows · "+windowsTabs.size(),(d,i)->remoteTabs());
        prompt.dialog.getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        prompt.show();
    }
    void remoteTabs(){
        String[] urls=windowsTabs.toArray(new String[0]);
        new Sheet(this).setTitle(tr("Вкладки Windows","Windows tabs"))
            .setItems(urls,(d,i)->newTab(urls[i]))
            .setNegativeButton(android.R.string.cancel,null)
            .setNeutralButton(tr("Очистити список","Clear list"),(d,i)->windowsTabs.clear()).show();
    }
    static ArrayList<String> links(JSONArray list)throws Exception{
        if(list.length()>500)throw new java.io.IOException("Limit");
        LinkedHashSet<String> out=new LinkedHashSet<>();
        for(int i=0;i<list.length();i++){
            String u=list.getString(i);
            if(u.length()>4096||!BrowserRules.web(u))throw new java.io.IOException("URL");
            out.add(u);
        }
        return new ArrayList<>(out);
    }
    void sync(String token){
        if(syncing||locked||privateMode)return;
        if(saved.size()>500){toast(tr("Ліміт 500 закладок","Limit of 500 bookmarks"));return;}
        ArrayList<String> marks=new ArrayList<>(saved);
        ArrayList<String> open=new ArrayList<>();
        for(Tab t:tabs)if(!t.url.isEmpty()&&t.url.length()<=4096&&BrowserRules.web(t.url))open.add(t.url);
        syncing=true;
        toast(tr("З’єднання з ПК…","Connecting to Windows…"));
        new Thread(()->{
            try{
                org.json.JSONObject request=new org.json.JSONObject();
                request.put("tabs",new JSONArray(open));request.put("marks",new JSONArray(marks));
                org.json.JSONObject data=new org.json.JSONObject(Nearby.exchange(token,request.toString()));
                ArrayList<String> incoming=links(data.getJSONArray("marks")),remote=links(data.getJSONArray("tabs"));
                runOnUiThread(()->{
                    syncing=false;if(isFinishing()||isDestroyed())return;
                    LinkedHashSet<String> all=new LinkedHashSet<>(saved);
                    all.addAll(incoming);saved.clear();saved.addAll(all);
                    windowsTabs.clear();windowsTabs.addAll(remote);
                    persist();refresh();if(home!=null)select(current);
                    toast(tr("Закладки синхронізовано","Bookmarks synced"));
                    if(!windowsTabs.isEmpty()&&hasWindowFocus())remoteTabs();
                });
            }catch(Exception failure){
                runOnUiThread(()->{
                    syncing=false;
                    if(!isDestroyed()&&!isFinishing())toast(tr("Перевірте Wi-Fi, IP і код. Ліміт 500 закладок.",
                        "Check Wi-Fi, address and code. Maximum 500 bookmarks."));
                });
            }
        },"AxeronSync").start();
    }

    void menu(){
        blur();
        Sheet m=new Sheet(this).setTitle(privateMode?tr("Інкогніто","Incognito"):"Axeron");
        LinearLayout row=box(false);
        row.addView(m.button(tr("Нова вкладка","New tab"),R.drawable.ic_add,false,()->newTab("")),flex(68));
        row.addView(new View(this),dp(6),1);
        row.addView(m.button(privateMode?tr("Вийти","Exit"):tr("Інкогніто","Incognito"),R.drawable.ic_moon,false,()->{
            if(privateMode)finish();
            else startActivity(PrivateActivity.session(this));
        }),flex(68));
        m.setView(row);
        if(!privateMode){
            m.action(tr("Закладки","Bookmarks"),R.drawable.ic_star,()->library(true))
             .action(tr("Історія","History"),R.drawable.ic_clock,()->library(false))
             .action("Axeron Sync",R.drawable.ic_sync,this::syncDialog);
            if(!current.url.isEmpty())m.action(tr("Поділитися","Share"),R.drawable.ic_share,()->
                startActivity(Intent.createChooser(new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT,current.url),null)));
            m.action(tr("Завантаження","Downloads"),R.drawable.ic_download,()->{
                try{startActivity(new Intent(DownloadManager.ACTION_VIEW_DOWNLOADS));}
                catch(ActivityNotFoundException e){toast(tr("Відкрийте застосунок Файли","Open the Files app"));}
            });
        }
        m.action("Axeron Shield",R.drawable.ic_shield,this::shieldMenu)
         .action(energyLabel(),R.drawable.ic_bolt,this::energy);
        if(!privateMode)m.action(tr("Налаштування","Settings"),R.drawable.ic_settings,this::settings);
        m.show();
    }
    String energyLabel(){return tr("Оптимізація  ·  ","Optimization  ·  ")+(lite?tr("Увімкнено","On"):tr("Вимкнено","Off"));}
    @SuppressLint("SetJavaScriptEnabled")
    void optimize(WebSettings s){
        s.setJavaScriptEnabled(!lite);
        s.setLoadsImagesAutomatically(!lite);
        s.setMediaPlaybackRequiresUserGesture(true);
    }
    void toggleLite(){
        lite=!lite;
        if(lite)icons.evictAll();
        if(!privateMode)prefs.edit().putBoolean("lite",lite).apply();
        for(Tab t:tabs)if(t.page!=null)optimize(t.page.getSettings());
        if(home!=null)select(current);
        toast(energyLabel());
    }
    void energy(){
        new Sheet(this).setTitle(energyLabel())
            .setMessage(tr("Вимикає JavaScript, завантаження зображень, фон головної та анімації Axeron. Деякі сайти не працюватимуть. Для повного застосування оновіть сторінку вручну.",
                "Disables JavaScript, automatic images, home artwork and Axeron animations. Some sites may break. Reload manually to apply fully."))
            .setPositiveButton(lite?tr("Вимкнути","Disable"):tr("Увімкнути","Enable"),(d,i)->toggleLite()).show();
    }
    void settings(){
        Sheet m=new Sheet(this).setTitle(tr("Налаштування","Settings"));
        m.action(pinEnabled()?tr("Змінити PIN","Change PIN"):tr("Увімкнути PIN","Enable PIN"),R.drawable.ic_shield,()->Pin.prompt(this,false,false));
        if(pinEnabled())m.action(tr("Вимкнути PIN","Disable PIN"),R.drawable.ic_close,()->Pin.prompt(this,false,true));
        m.action(energyLabel(),R.drawable.ic_bolt,this::energy)
         .action(tr("Пошук","Search")+"  ·  "+BrowserRules.ENGINES[engine],R.drawable.ic_search,()->
             new Sheet(this).setTitle(tr("Пошуковик","Search engine"))
             .setSingleChoiceItems(BrowserRules.ENGINES,engine,(a,n)->{
                engine=n;prefs.edit().putInt("engine",n).apply();if(home!=null)select(current);
             }).show())
         .action(tr("Очистити дані","Clear browsing data"),R.drawable.ic_reload,this::clear)
         .action(tr("Про Axeron","About Axeron"),R.drawable.ic_home,()->new Sheet(this).setTitle("Axeron Mobile · 0.3.1")
            .setMessage("Xolzp Code Labs · Android WebView\nGPL-3.0-only · ZXing 3.5.3 / Apache 2.0")
            .setPositiveButton("GitHub",(d,i)->newTab("https://github.com/xolzp/Axeron-OSS")).show()).show();
    }
    void goBack(){
        if(locked||current==null)return;
        if(address.hasFocus()){blur();return;}
        if(current.page!=null&&current.page.canGoBack()){current.page.goBack();return;}
        if(tabs.size()>1){close(current);return;}
        if(!current.url.isEmpty()){close(current);return;}
        if(privateMode)finish();else moveTaskToBack(true);
    }
    @Override public void onBackPressed(){goBack();}
    void read(String key,ArrayList<String> dest){
        try{
            JSONArray data=new JSONArray(prefs.getString(key,"[]"));
            for(int i=0;i<data.length();i++){
                String url=data.optString(i);
                if(BrowserRules.web(url)||(key.equals("tabs")&&url.isEmpty()))dest.add(url);
            }
        }catch(Exception ignored){}
    }
    boolean historyLoaded;
    void loadHistory(){
        if(historyLoaded||privateMode)return;
        read("history",history);historyLoaded=true;
    }
    @Override public void onTrimMemory(int level){
        super.onTrimMemory(level);
        if(level>=TRIM_MEMORY_UI_HIDDEN||level==TRIM_MEMORY_RUNNING_CRITICAL)icons.evictAll();
    }
    void persist(){
        if(privateMode||current==null)return;
        JSONArray links=new JSONArray();
        for(Tab t:tabs)links.put(t.url);
        SharedPreferences.Editor change=prefs.edit().putString("tabs",links.toString()).putInt("selected",tabs.indexOf(current))
            .putString("saved",new JSONArray(saved).toString());
        if(historyLoaded)change.putString("history",new JSONArray(history).toString());
        change.apply();
    }
    @Override protected void onPause(){
        if(scanner!=null){scanner.stop();scanner.sheet.dialog.dismiss();scanner=null;}
        persist();if(current!=null&&current.page!=null)current.page.onPause();super.onPause();
    }
    @Override protected void onStop(){
        if(sheet!=null){sheet.dialog.dismiss();sheet=null;}
        if(pinEnabled()){
            locked=true;root.setVisibility(View.INVISIBLE);
        }
        super.onStop();
    }
    @Override protected void onResume(){
        super.onResume();
        if(locked){if(sheet==null||!sheet.dialog.isShowing())Pin.prompt(this,true,false);return;}
        if(current!=null&&current.page!=null)current.page.onResume();
    }
    @Override protected void onDestroy(){
        if(sheet!=null)sheet.dialog.dismiss();
        if(surface!=null)surface.removeAllViews();
        for(Tab t:tabs)if(t.page!=null){WebView w=t.page;t.page=null;w.destroy();}
        super.onDestroy();
    }
}
