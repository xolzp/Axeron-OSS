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
    boolean wide,uk;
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
        prefs=getSharedPreferences("axeron",MODE_PRIVATE);
        shield=prefs.getBoolean("shield",true);engine=prefs.getInt("engine",0);
        if(engine<0||engine>=BrowserRules.ENGINES.length)engine=0;
        read("saved",saved);read("history",history);
        root=box(true);root.setBackgroundColor(BG);
        root.setFocusableInTouchMode(true);
        if(Build.VERSION.SDK_INT>=30)insets();
        setContentView(root);
        layout();
        ArrayList<String> restored=new ArrayList<>();read("tabs",restored);
        for(String link:restored)if(tabs.size()<40){
            Tab tab=new Tab();tab.url=link;tabs.add(tab);
        }
        String opened=link(getIntent());
        if(opened!=null&&state==null)newTab(opened);
        else if(tabs.isEmpty())newTab("");
        else select(tabs.get(Math.max(0,Math.min(tabs.size()-1,prefs.getInt("selected",0)))));
        if(Build.VERSION.SDK_INT>=33)registerBack();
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
        String url=link(intent);if(url!=null)newTab(url);
    }
    @Override public void onConfigurationChanged(Configuration cfg){
        super.onConfigurationChanged(cfg);
        if(wide!=(cfg.screenWidthDp>=700)){
            if(surface!=null)surface.removeAllViews();
            root.removeAllViews();layout();select(current);
        }
    }
    void layout(){
        wide=getResources().getConfiguration().screenWidthDp>=700;
        surface=new FrameLayout(this);surface.setFocusableInTouchMode(true);
        chrome=box(true);chrome.setBackgroundColor(PANEL);
        LinearLayout nav=box(false),bar=box(false);
        bar.setPadding(dp(4),dp(4),dp(4),dp(4));
        back=icon(R.drawable.ic_back,tr("Назад","Back"),this::goBack);
        forward=icon(R.drawable.ic_forward,tr("Уперед","Forward"),()->{if(current.page!=null)current.page.goForward();});
        ImageButton start=icon(R.drawable.ic_home,tr("Головна","Home"),()->{
            if(!current.url.isEmpty())newTab("");else editAddress();
        });
        star=icon(R.drawable.ic_star,tr("Закладка","Bookmark"),this::bookmark);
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
    }
    void close(Tab t){
        int index=tabs.indexOf(t);if(index<0)return;
        tabs.remove(t);
        if(t.page!=null){
            if(current==t)surface.removeAllViews();
            t.page.stopLoading();t.page.destroy();t.page=null;
        }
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
        if(!address.hasFocus()){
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
        s.setJavaScriptEnabled(true);s.setDomStorageEnabled(true);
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
                t.title="";t.progress=5;if(t==current){refresh();drawTabs();}
            }
            @Override public void doUpdateVisitedHistory(WebView v,String u,boolean reload){
                if(v==t.page&&BrowserRules.web(u)){t.url=u;if(current==t)refresh();}
            }
            @Override public void onPageFinished(WebView v,String url){
                if(v!=t.page)return;
                String actual=v.getUrl();
                if(BrowserRules.web(actual)){
                    t.url=actual;
                    history.remove(actual);history.add(0,actual);
                    if(history.size()>200)history.remove(history.size()-1);
                }
                t.progress=100;if(t==current)refresh();drawTabs();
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
                if(v==t.page){t.progress=n;if(t==current)refresh();}
            }
            @Override public void onReceivedTitle(WebView v,String name){
                if(v==t.page&&name!=null){t.title=name.substring(0,Math.min(150,name.length()));drawTabs();}
            }
        });
        w.setDownloadListener((url,agent,header,mime,length)->{
            if(current==t&&w==t.page&&BrowserRules.web(url))download(url,agent,header,mime);
        });
        w.setOnLongClickListener(v->{
            WebView.HitTestResult hit=w.getHitTestResult();
            String u=hit.getExtra();
            if(!BrowserRules.web(u))return false;
            new AlertDialog.Builder(this).setTitle(host(u)).setItems(new String[]{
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
        new AlertDialog.Builder(this).setTitle(tr("Завантажити файл?","Download file?"))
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
    void showHome(){
        ScrollView view=new ScrollView(this);view.setFillViewport(true);home=view;
        LinearLayout wrap=box(true);wrap.setGravity(Gravity.CENTER);
        wrap.setPadding(dp(20),dp(22),dp(20),dp(22));
        LinearLayout body=box(true);body.setGravity(Gravity.CENTER_HORIZONTAL);
        LinearLayout brand=box(false);brand.setGravity(Gravity.CENTER);
        ImageView mark=new ImageView(this);mark.setImageResource(R.drawable.mark);
        brand.addView(mark,dp(54),dp(54));
        TextView heading=label(" Axeron",36,FG);heading.setTypeface(Typeface.DEFAULT_BOLD);
        heading.setLetterSpacing(-.04f);brand.addView(heading);
        body.addView(brand,MATCH_PARENT,dp(80));
        TextView search=label(tr("Пошук у ","Search with ")+BrowserRules.ENGINES[engine],16,FG);
        search.setBackground(shape(SOFT,32));search.setPadding(dp(20),0,dp(16),0);
        search.setCompoundDrawablesWithIntrinsicBounds(R.drawable.ic_search,0,R.drawable.ic_forward,0);
        search.setCompoundDrawablePadding(dp(14));search.setOnClickListener(v->editAddress());
        LinearLayout.LayoutParams sp=new LinearLayout.LayoutParams(MATCH_PARENT,dp(60));
        sp.setMargins(0,dp(14),0,dp(26));body.addView(search,sp);
        ArrayList<String> links=new ArrayList<>(saved);
        for(String link:new String[]{"https://www.youtube.com/","https://www.wikipedia.org/","https://github.com/","https://xolzp.github.io/Axeron-OSS/"})
            if(!links.contains(link))links.add(link);
        int columns=wide?6:4;
        for(int i=0;i<Math.min(columns*2,links.size());i+=columns){
            LinearLayout row=box(false);
            for(int k=0;k<columns;k++){
                LinearLayout tile=box(true);tile.setGravity(Gravity.CENTER);
                row.addView(tile,flex(88));
                if(i+k>=links.size())continue;
                String url=links.get(i+k),h=host(url).replaceFirst("^www[.]","");
                String name=h.equals("xolzp.github.io")?"Axeron":h.split("[.]")[0];
                if(name.isEmpty())name=h;
                TextView letter=label(name.substring(0,1).toUpperCase(Locale.ROOT),20,TEAL);
                letter.setGravity(Gravity.CENTER);letter.setBackground(shape(0xff193430,18));
                tile.addView(letter,dp(48),dp(48));
                TextView caption=label(name.substring(0,1).toUpperCase(Locale.ROOT)+name.substring(1),12,SUB);
                caption.setGravity(Gravity.CENTER);tile.addView(caption,MATCH_PARENT,dp(30));
                tile.setContentDescription(h);tile.setOnClickListener(v->navigate(current,url));
            }
            body.addView(row,MATCH_PARENT,dp(88));
        }
        TextView badge=label(shield?tr("Axeron Shield увімкнено","Axeron Shield is on"):tr("Захист вимкнено","Shield is off"),13,shield?TEAL:SUB);
        badge.setGravity(Gravity.CENTER);badge.setOnClickListener(v->shieldMenu());
        body.addView(badge,MATCH_PARENT,dp(56));
        wrap.addView(body,wide?dp(560):MATCH_PARENT,WRAP_CONTENT);
        view.addView(wrap,MATCH_PARENT,WRAP_CONTENT);surface.addView(view);
    }
    void bookmark(){
        String u=current.url;
        if(u.isEmpty()){library(true);return;}
        if(saved.remove(u))toast(tr("Закладку видалено","Bookmark removed"));
        else{saved.add(0,u);toast(tr("Закладку збережено","Bookmark saved"));}
        persist();refresh();
    }
    void library(boolean bookmarks){
        ArrayList<String> entries=bookmarks?saved:history;
        String heading=bookmarks?tr("Закладки","Bookmarks"):tr("Історія","History");
        if(entries.isEmpty()){toast(heading+" · "+tr("Поки порожньо","Empty"));return;}
        String[] urls=entries.toArray(new String[0]);
        AlertDialog dialog=new AlertDialog.Builder(this).setTitle(heading)
            .setItems(urls,(d,i)->{blur();navigate(current,urls[i]);})
            .setNegativeButton(android.R.string.cancel,null).create();
        dialog.getListView().setOnItemLongClickListener((list,v,i,id)->{
            dialog.dismiss();
            new AlertDialog.Builder(this).setMessage(urls[i]).setPositiveButton(tr("Видалити","Remove"),(d,n)->{
                entries.remove(urls[i]);persist();refresh();if(home!=null)select(current);
            }).setNegativeButton(android.R.string.cancel,null).show();
            return true;
        });
        dialog.show();
    }
    void tabList(){
        blur();
        LinearLayout rows=box(true);
        ScrollView list=new ScrollView(this);list.addView(rows);
        AlertDialog dialog=new AlertDialog.Builder(this).setTitle(tr("Вкладки","Tabs")+" · "+tabs.size())
            .setView(list).setPositiveButton(tr("+ Нова вкладка","+ New tab"),(d,n)->newTab(""))
            .setNegativeButton(android.R.string.cancel,null).create();
        for(Tab t:tabs){
            LinearLayout row=box(false);
            if(current==t)row.setBackgroundColor(SOFT);
            TextView item=label(title(t),16,current==t?TEAL:FG);
            item.setPadding(dp(22),0,0,0);
            item.setOnClickListener(v->{dialog.dismiss();select(t);});
            row.addView(item,flex(60));
            row.addView(icon(R.drawable.ic_close,tr("Закрити","Close")+" "+title(t),()->{
                dialog.dismiss();close(t);
            }));
            rows.addView(row,MATCH_PARENT,dp(60));
        }
        dialog.show();
    }
    void shieldMenu(){
        new AlertDialog.Builder(this).setTitle("Axeron Shield")
            .setMessage(tr("Блокує запити до 25 рекламних та аналітичних доменів і їхніх піддоменів. Налаштування діє для всіх вкладок із наступного запиту.",
                "Blocks requests to 25 advertising and analytics domains and their subdomains. Applies to all tabs starting with the next request."))
            .setPositiveButton(shield?tr("Вимкнути","Disable"):tr("Увімкнути","Enable"),(d,i)->{
                shield=!shield;prefs.edit().putBoolean("shield",shield).apply();refresh();if(home!=null)select(current);
            }).setNegativeButton(android.R.string.cancel,null).show();
    }
    void clear(){
        boolean[] choices={true,false,false,false};
        new AlertDialog.Builder(this).setTitle(tr("Очистити дані","Clear browsing data"))
            .setMultiChoiceItems(new String[]{tr("Історія Axeron","Axeron history"),tr("Кеш сторінок","Page cache"),
                tr("Cookies (вихід з акаунтів)","Cookies (signs you out)"),tr("Сховища сайтів WebStorage","Site WebStorage")},choices,
                (d,i,on)->choices[i]=on)
            .setPositiveButton(tr("Очистити","Clear"),(d,n)->{
                if(choices[0]){history.clear();for(Tab t:tabs)if(t.page!=null)t.page.clearHistory();persist();}
                if(choices[1]){
                    WebView w=current.page!=null?current.page:new WebView(this);
                    w.clearCache(true);if(current.page==null)w.destroy();
                }
                if(choices[2])CookieManager.getInstance().removeAllCookies(ok->CookieManager.getInstance().flush());
                if(choices[3])WebStorage.getInstance().deleteAllData();
            }).setNegativeButton(android.R.string.cancel,null).show();
    }
    void menu(){
        blur();
        new AlertDialog.Builder(this).setTitle("Axeron")
            .setItems(new String[]{tr("Нова вкладка","New tab"),tr("Закладки","Bookmarks"),tr("Історія","History"),
                tr("Поділитися","Share"),"Axeron Shield",tr("Пошук","Search")+" · "+BrowserRules.ENGINES[engine],
                tr("Очистити дані","Clear browsing data"),tr("Завантаження","Downloads"),tr("Про Axeron","About Axeron")},
            (d,i)->{
                switch(i){
                    case 0:newTab("");break;
                    case 1:library(true);break;
                    case 2:library(false);break;
                    case 3:if(!current.url.isEmpty())startActivity(Intent.createChooser(new Intent(Intent.ACTION_SEND)
                        .setType("text/plain").putExtra(Intent.EXTRA_TEXT,current.url),null));break;
                    case 4:shieldMenu();break;
                    case 5:new AlertDialog.Builder(this).setTitle(tr("Пошуковик","Search engine"))
                        .setSingleChoiceItems(BrowserRules.ENGINES,engine,(a,n)->{
                            engine=n;prefs.edit().putInt("engine",n).apply();a.dismiss();if(home!=null)select(current);
                        }).show();break;
                    case 6:clear();break;
                    case 7:try{startActivity(new Intent(DownloadManager.ACTION_VIEW_DOWNLOADS));}
                        catch(ActivityNotFoundException e){toast(tr("Відкрийте застосунок Файли","Open the Files app"));}break;
                    case 8:new AlertDialog.Builder(this).setTitle("Axeron Mobile · 0.1.0 α")
                        .setMessage("Xolzp Code Labs · Android WebView\nGPL-3.0-only\n\n"+tr("Адреси вкладок, історія та закладки зберігаються на пристрої. Приватного режиму в цій версії немає.",
                        "Tab URLs, browsing history and bookmarks are saved on this device. This preview has no private mode."))
                        .setPositiveButton("GitHub",(a,k)->newTab("https://github.com/xolzp/Axeron-OSS"))
                        .setNegativeButton(android.R.string.ok,null).show();break;
                }
            }).show();
    }
    void goBack(){
        if(address.hasFocus()){blur();return;}
        if(current.page!=null&&current.page.canGoBack()){current.page.goBack();return;}
        if(tabs.size()>1){close(current);return;}
        if(!current.url.isEmpty()){close(current);return;}
        moveTaskToBack(true);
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
    void persist(){
        JSONArray links=new JSONArray();
        for(Tab t:tabs)links.put(t.url);
        prefs.edit().putString("tabs",links.toString()).putInt("selected",tabs.indexOf(current))
            .putString("saved",new JSONArray(saved).toString()).putString("history",new JSONArray(history).toString()).apply();
    }
    @Override protected void onPause(){
        persist();if(current!=null&&current.page!=null)current.page.onPause();super.onPause();
    }
    @Override protected void onResume(){
        super.onResume();if(current!=null&&current.page!=null)current.page.onResume();
    }
    @Override protected void onDestroy(){
        surface.removeAllViews();
        for(Tab t:tabs)if(t.page!=null){WebView w=t.page;t.page=null;w.destroy();}
        super.onDestroy();
    }
}
