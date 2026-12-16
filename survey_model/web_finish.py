# SPDX-License-Identifier: GPL-3.0-only
"""Transfer static normals and sample the viewer's four atlas quadrants in metres."""
import bpy
import numpy as np

def road_overlay():
    """Suppress only the coincident base plate, without deleting the source triangles."""
    obj = bpy.data.objects['sites · 0014']
    patch = bpy.data.materials['门区共面石板 · 连续沥青']
    graph = bpy.data.node_groups.new('仅隐藏门下重复底板','GeometryNodeTree')
    for mode in ('INPUT','OUTPUT'):
        graph.interface.new_socket(name='Geometry',in_out=mode,socket_type='NodeSocketGeometry')
    src = graph.nodes.new('NodeGroupInput')
    dst = graph.nodes.new('NodeGroupOutput')
    sel = graph.nodes.new('GeometryNodeMaterialSelection')
    sel.inputs['Material'].default_value = patch
    cut = graph.nodes.new('GeometryNodeDeleteGeometry')
    cut.domain = 'FACE'
    src.location,sel.location,cut.location,dst.location = (-440,80),(-440,-100),(-150,80),(100,80)
    graph.links.new(src.outputs[0],cut.inputs['Geometry'])
    graph.links.new(sel.outputs[0],cut.inputs['Selection'])
    graph.links.new(cut.outputs[0],dst.inputs[0])
    obj.modifiers.new('门下路面 · 隐藏重复底板','NODES').node_group = graph
    bpy.context.view_layer.update()
    evaluated = obj.evaluated_get(bpy.context.evaluated_depsgraph_get())
    assert len(obj.data.polygons)-len(evaluated.data.polygons)==2

def plaque():
    """Keep source RGB and geometry, override the one stone-coloured sliver in the sign."""
    mesh = bpy.data.meshes['sites · 0014']
    face = mesh.polygons[7587]
    assert abs(face.area-.028)<.01
    assert mesh.color_attributes['RGB'].data[face.loop_start].color_srgb[0]>.8
    mat = bpy.data.materials.new('校名匾面 · 补齐细缝')
    mat.diffuse_color = (*[((k/255+.055)/1.055)**2.4 for k in (121,108,86)],1)
    mat.roughness = .8
    mesh.materials.append(mat)
    face.material_index = len(mesh.materials)-1

def surfaces(folder, paint):
    textures = []
    for key in ('color','bump'):
        img = bpy.data.images.load(str(folder/(key+'.webp')))
        img.colorspace_settings.name = 'Non-Color'
        img.pack()
        textures.append(img)

    def atlas(label, index, influence):
        mat = paint(label)
        t = mat.node_tree
        shader = next(n for n in t.nodes if n.type=='BSDF_PRINCIPLED')
        vc = next(n for n in t.nodes if n.type=='VERTEX_COLOR')
        vc.location = (-470,390)
        def node(kind,x,y):
            n = t.nodes.new('ShaderNode'+kind)
            n.location = (x,y)
            return n
        link = t.links.new
        def vec(op, x,y, a, b=None):
            n = node('VectorMath',x,y)
            n.operation = op
            link(a,n.inputs[0])
            if b is not None:n.inputs[1].default_value = b
            return n.outputs[0]
        uv = node('TexCoord',-1530,120).outputs['UV']
        st = vec('FRACTION',-1330,120,uv)
        scaled = vec('MULTIPLY',-1140,120,st,(.499,-.499,0))
        at = vec('ADD',-950,120,scaled,(.5*(index%2)+.0005,.9995-.5*(index//2),0))
        def sample(tex,y):
            n = node('TexImage',-750,y)
            n.image = tex
            link(at,n.inputs['Vector'])
            return n.outputs[0]
        col = vec('MULTIPLY',-430,110,sample(textures[0],100),(2.,2.,2.))
        mix = node('MixRGB',-185,210)
        mix.blend_type = 'MULTIPLY'
        mix.inputs[0].default_value = influence
        link(vc.outputs[0],mix.inputs[1])
        link(col,mix.inputs[2])
        link(mix.outputs[0],shader.inputs[0])
        # WebGL stores the two tangent components and roughness, not an RGB normal map.
        rg = vec('MULTIPLY',-430,-200,sample(textures[1],-220),(1,1,0))
        normal = node('NormalMap',-60,-180)
        normal.inputs['Strength'].default_value = .33 if index==2 else .24
        link(vec('ADD',-250,-230,rg,(0,0,1)),normal.inputs['Color'])
        link(normal.outputs[0],shader.inputs['Normal'])
        shader.inputs['Roughness'].default_value = .44 if index==2 else .76
        if index==1:
            # Very fine diffuse colour variation is more stable than subpixel displacement.
            geom = node('NewGeometry',-830,-600)
            grain = node('TexNoise',-605,-600)
            grain.inputs['Scale'].default_value = 9.2
            grain.inputs['Detail'].default_value = 4.
            link(geom.outputs['Position'],grain.inputs[0])
            tint = node('MixRGB',-190,510)
            tint.blend_type = 'OVERLAY'
            tint.inputs[0].default_value = .47
            link(mix.outputs[0],tint.inputs[1])
            link(grain.outputs[0],tint.inputs[2])
            link(tint.outputs[0],shader.inputs[0])
        return mat
    mats = [atlas(label,i,weight) for i,(label,weight) in enumerate([
        ('原图集 · 草地',.69),('原图集 · 路面',.84),('原图集 · 琉璃瓦',.83),('原图集 · 砖墙',.64)])]
    patch = mats[1].copy()
    patch.name = '门区共面石板 · 连续沥青'
    t = patch.node_tree
    vc = next(n for n in t.nodes if n.type=='VERTEX_COLOR')
    socket = vc.outputs[0].links[0].to_socket
    t.nodes.remove(vc)
    socket.default_value = (*[((k/255+.055)/1.055)**2.4 for k in (114,117,117)],1)
    return mats + [patch]

def finish(mesh,rows,coords,key,materials,water):
    # Blender's low-level mesh API defaults to smooth shading on welded corners.
    # The viewer sends one normal per triangle. Preserve hard edges between planes.
    mesh.shade_flat()
    normals = rows['normal'][::3].astype('f')/127
    normals /= np.maximum(np.linalg.norm(normals,axis=1,keepdims=True),1e-8)
    if key in ('sites','details','area'):
        # Custom per-corner normals compensate for position quantization on small details.
        mesh.normals_split_custom_set(np.repeat(normals,3,axis=0).tolist())
    kinds = rows['kind'][::3]
    nz = normals[:,2]
    rgb = rows['rgb'][::3].astype('f')
    idx = np.zeros(len(kinds),dtype='i')
    idx[(kinds==4)&(nz>.65)] = 1
    idx[(kinds==5)&(nz>.65)] = 2
    idx[(kinds==2)&(rgb[:,1]>rgb[:,0]*1.1)&(nz>.2)] = 3
    idx[((kinds==0)|(kinds==1))&(abs(nz)<.22)&(rgb[:,0]>110)&(rgb[:,0]>rgb[:,1]*1.31)] = 4
    idx[kinds==3] = 6
    if not idx.any():return
    p = (rows['xyz']*coords[5:8]+coords[2:5]).reshape(-1,3,3)
    if key=='sites':
        overlap = ((np.abs(p[:,:,2]-.13)<.0001).all(1)&
                   (np.abs(p[:,:,1].mean(1)+540.15)<3.56)&
                   (np.abs(p[:,:,0].mean(1)+134.4)<14.6)&
                   (np.ptp(p[:,:,0],axis=1)>28)&(rgb==[180,175,162]).all(1))
        idx[overlap] = 5
        if overlap.any(): print('COPLANAR',mesh.name,overlap.sum(),flush=True)
    for mat in [*materials,water]:
        mesh.materials.append(mat)
    mesh.polygons.foreach_set('material_index',idx)
    u = np.stack([normals[:,1],-normals[:,0],np.zeros_like(nz)],axis=1)
    u[(idx<=2)|(np.linalg.norm(u,axis=1)<.01)] = (1,0,0)
    u /= np.linalg.norm(u,axis=1)[:,None]
    v = np.cross(normals,u)
    uv = np.stack([np.einsum('ijk,ik->ij',p,d) for d in (u,v)],axis=2)
    uv /= np.array([1,2,3,2.12,2.27,3,1])[idx,None,None]
    layer = mesh.uv_layers.new(name='Surface')
    layer.uv.foreach_set('vector',np.ascontiguousarray(uv,dtype='f').ravel())
