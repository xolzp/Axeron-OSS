package com.xolzp.axeron;

import android.graphics.SurfaceTexture;
import android.hardware.Camera;
import android.view.TextureView;
import com.google.zxing.*;
import java.util.concurrent.*;

@SuppressWarnings("deprecation")
final class ScannerView extends TextureView implements TextureView.SurfaceTextureListener {
    final BrowserActivity a;
    final Sheet sheet;
    final ExecutorService worker=Executors.newSingleThreadExecutor();
    Camera camera;
    ScannerView(BrowserActivity a,Sheet sheet){
        super(a);this.a=a;this.sheet=sheet;
        setSurfaceTextureListener(this);
        sheet.dialog.setOnDismissListener(d->{
            stop();if(a.scanner==this)a.scanner=null;if(a.sheet==sheet)a.sheet=null;
        });
    }
    void next(){
        if(camera==null)return;
        camera.setOneShotPreviewCallback((bytes,c)->{
            if(c!=camera||worker.isShutdown())return;
            Camera.Size size=c.getParameters().getPreviewSize();
            worker.execute(()->{
                try{
                    String token=SyncQR.decode(new PlanarYUVLuminanceSource(bytes,size.width,size.height,0,0,size.width,size.height,false));
                    post(()->{if(c==camera&&sheet.dialog.isShowing()){
                        stop();sheet.dialog.dismiss();a.syncDialog(token);
                    }});
                }catch(Exception ignored){postDelayed(this::next,140);}
            });
        });
    }
    public void onSurfaceTextureAvailable(SurfaceTexture surface,int width,int height){
        if(worker.isShutdown())return;
        try{
            Camera.CameraInfo info=new Camera.CameraInfo();
            int id=0;
            for(;id<Camera.getNumberOfCameras();id++){
                Camera.getCameraInfo(id,info);
                if(info.facing==Camera.CameraInfo.CAMERA_FACING_BACK)break;
            }
            camera=Camera.open(id);
            Camera.Parameters p=camera.getParameters();
            Camera.Size best=null;
            for(Camera.Size s:p.getSupportedPreviewSizes())
                if(s.width<=1280&&(best==null||s.width>best.width))best=s;
            if(best!=null)p.setPreviewSize(best.width,best.height);
            if(p.getSupportedFocusModes().contains(Camera.Parameters.FOCUS_MODE_CONTINUOUS_PICTURE))
                p.setFocusMode(Camera.Parameters.FOCUS_MODE_CONTINUOUS_PICTURE);
            camera.setParameters(p);
            camera.setDisplayOrientation((info.orientation+360-getDisplay().getRotation()*90)%360);
            camera.setPreviewTexture(surface);camera.startPreview();next();
        }catch(Exception error){
            stop();sheet.dialog.dismiss();a.manual();
        }
    }
    void stop(){
        if(camera!=null){Camera c=camera;camera=null;c.release();}
        worker.shutdownNow();
    }
    public boolean onSurfaceTextureDestroyed(SurfaceTexture s){stop();return true;}
    public void onSurfaceTextureSizeChanged(SurfaceTexture s,int w,int h){}
    public void onSurfaceTextureUpdated(SurfaceTexture s){}
}
