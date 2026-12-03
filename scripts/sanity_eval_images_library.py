"""Sanity check (NOT an independent test): run production ONNX models on the local Images/ library.
Preprocessing mirrors src/services/onnx/imagePreprocessor.ts (aspect-preserving center crop -> 224)."""
import sys, os, json, time, numpy as np, onnxruntime as ort
from PIL import Image
root, models = sys.argv[1], sys.argv[2]
CFG = {
 'Tomato': ('tomato_mobilenetv3_v2.onnx', 'imagenet', False,
   ['Bacterial_Spot','Early_Blight','Late_Blight','Leaf_Mold','Septoria_Leaf_Spot','Spider_Mites','Target_Spot','Yellow_Leaf_Curl_Virus','Mosaic_Virus','Healthy']),
 'Potato': ('potato_disease.onnx', 'unit', True, ['Early_Blight','Healthy','Late_Blight']),
 'Chilli': ('chilli_disease.onnx', 'unit', True,
   ['Bacterial_Spot','Cercospora_Leaf_Spot','Leaf_Curl_Virus','Healthy','Nutrient_Deficiency','Others','Powdery_Mildew','White_Spot_Anthracnose']),
}
M, S = np.array([0.485,0.456,0.406],np.float32), np.array([0.229,0.224,0.225],np.float32)
def prep(path, norm, mode):
    im = Image.open(path).convert('RGB'); w,h = im.size
    if mode == 'crop':
        s = min(w,h); im = im.crop(((w-s)//2,(h-s)//2,(w-s)//2+s,(h-s)//2+s))
    im = im.resize((224,224), Image.BILINEAR)
    x = np.asarray(im, np.float32)/255.0
    if norm == 'imagenet': x = (x-M)/S
    return x.transpose(2,0,1)[None]
def softmax(z): z=z-z.max(); e=np.exp(z); return e/e.sum()
out = {}
for crop,(fn,norm,has_sm,classes) in CFG.items():
    sess = ort.InferenceSession(os.path.join(models,fn), providers=['CPUExecutionProvider'])
    name = sess.get_inputs()[0].name
    for mode in ('crop','stretch'):
        conf = np.zeros((len(classes),len(classes)),int); lat=[]; wrong_conf=[]
        for ci,cls in enumerate(classes):
            d = os.path.join(root,crop,cls)
            for f in sorted(os.listdir(d)):
                x = prep(os.path.join(d,f), norm, mode)
                t=time.perf_counter(); y = sess.run(None,{name:x})[0][0]; lat.append((time.perf_counter()-t)*1000)
                p = y if has_sm else softmax(y); k=int(p.argmax()); conf[ci,k]+=1
                if k!=ci: wrong_conf.append(float(p[k]))
        rec = conf.diagonal()/conf.sum(1); prec = conf.diagonal()/np.maximum(conf.sum(0),1)
        f1 = np.where(rec+prec>0, 2*rec*prec/np.maximum(rec+prec,1e-9), 0)
        out[f"{crop}/{mode}"] = dict(n=int(conf.sum()), acc=round(float(conf.trace()/conf.sum()),4), macro_f1=round(float(f1.mean()),4),
            per_class_recall={c:f"{conf[i,i]}/{conf[i].sum()}" for i,c in enumerate(classes)},
            confusions={f"{classes[i]}->{classes[j]}":int(conf[i,j]) for i in range(len(classes)) for j in range(len(classes)) if i!=j and conf[i,j]},
            median_ms=round(float(np.median(lat)),1), wrong_with_conf_over_90=sum(c>0.9 for c in wrong_conf), n_wrong=len(wrong_conf))
print(json.dumps(out, indent=1))
