# アプリのアイコン・起動画面を作る（案1・26 罰ガチャのカプセル）。python3 scripts/make_icons.py assets
from PIL import Image, ImageDraw, ImageFont, ImageFilter
import sys
S=2048
FONT='/usr/share/fonts/opentype/noto/NotoSansCJK-Black.ttc'
def stripes(img,c1=(20,18,16),c2=(36,32,26),w=110):
    d=ImageDraw.Draw(img); W,H=img.size
    d.rectangle([0,0,W,H],fill=c1)
    for x in range(-H,W+H,w*2):
        d.polygon([(x,0),(x+w,0),(x+w-H,H),(x-H,H)],fill=c2)
def capsule(img,cx,cy,r,top=(255,210,63),bot=(255,79,139),label='罰'):
    d=ImageDraw.Draw(img)
    # shadow
    sh=Image.new('L',img.size,0); ImageDraw.Draw(sh).ellipse([cx-r+30,cy-r+60,cx+r+30,cy+r+60],fill=150)
    sh=sh.filter(ImageFilter.GaussianBlur(40)); img.paste((0,0,0,160),(0,0),sh)
    d=ImageDraw.Draw(img)
    d.ellipse([cx-r,cy-r,cx+r,cy+r],fill=bot)
    d.pieslice([cx-r,cy-r,cx+r,cy+r],180,360,fill=top)
    # 斜めの継ぎ目（細め）と、上半分の中に見える丸い影＝カプセルらしさ
    d.ellipse([cx-r*0.55,cy-r*0.55,cx+r*0.55,cy-r*0.1],fill=(255,226,120))
    d.line([cx-r,cy,cx+r,cy],fill=(20,18,16),width=int(r*0.05))
    # re-mask band to circle
    m=Image.new('L',img.size,0); ImageDraw.Draw(m).ellipse([cx-r,cy-r,cx+r,cy+r],fill=255)
    # outline
    d.ellipse([cx-r,cy-r,cx+r,cy+r],outline=(20,18,16),width=int(r*0.07))
    # shine
    d.ellipse([cx-r*0.62,cy-r*0.78,cx-r*0.22,cy-r*0.5],fill=(255,240,190))
    # label on bottom half
    f=ImageFont.truetype(FONT,int(r*0.78),index=0)
    tw=d.textbbox((0,0),label,font=f)
    w=tw[2]-tw[0]; h=tw[3]-tw[1]
    d.text((cx-w/2-tw[0],cy+r*0.48-h/2-tw[1]),label,font=f,fill=(20,18,16))
    return m
def icon(path,size=1024,pad=0.0):
    img=Image.new('RGB',(S,S)); stripes(img)
    cap=Image.new('RGBA',(S,S),(0,0,0,0)); capsule(cap,S//2,int(S*0.5),int(S*0.36*(1-pad)))
    cap=cap.rotate(-22,resample=Image.BICUBIC,center=(S//2,S//2))
    img.paste(cap,(0,0),cap)
    img.resize((size,size),Image.LANCZOS).save(path)
def splash(path):
    W,H=1284,2778
    img=Image.new('RGB',(W*2,H*2),(17,17,17))
    cap=Image.new('RGBA',img.size,(0,0,0,0)); capsule(cap,W,int(H*0.92),int(W*0.42))
    cap=cap.rotate(-22,resample=Image.BICUBIC,center=(W,int(H*0.92))); img.paste(cap,(0,0),cap)
    d=ImageDraw.Draw(img); f=ImageFont.truetype(FONT,int(W*0.24),index=0)
    t='ノリダン'; b=d.textbbox((0,0),t,font=f); d.text((W-(b[2]-b[0])/2-b[0],int(H*1.28)),t,font=f,fill=(255,210,63))
    img.resize((W,H),Image.LANCZOS).save(path)
icon(sys.argv[1]+'/icon.png')
icon(sys.argv[1]+'/adaptive-icon.png',pad=0.25)
splash(sys.argv[1]+'/splash.png')
