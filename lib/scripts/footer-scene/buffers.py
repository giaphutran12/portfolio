"""Shows a scene to Blender and brings back plain data for every pixel: where it is, which way it faces, its own ruling, and how light falls on it.
No picture comes out of here, only numbers; the engraving is made in engrave.py."""
import bpy, sys, numpy as np, math, os, json
import OpenEXR

def load(path_or_arrays, name):
    d = np.load(path_or_arrays) if isinstance(path_or_arrays, str) else path_or_arrays
    v = d["v"].reshape(-1, 3); n = len(v) // 3; me = bpy.data.meshes.new(name)
    key = np.round(v * 2000).astype(np.int64) ; part = np.repeat(d["part"], 3).astype(np.int64)
    k = np.c_[key, part]; _, first, inv = np.unique(k, axis=0, return_index=True, return_inverse=True); inv = inv.ravel(); pts = v[first]
    f = inv.reshape(-1, 3); ok = (f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2]); f = f[ok]; uv = d["uv"][ok].reshape(-1, 2); mat = d["mat"][ok]; prt = d["part"][ok]; smo = d["smooth"][ok]
    me.vertices.add(len(pts)); me.vertices.foreach_set("co", pts.astype(np.float32).ravel()); me.loops.add(len(f) * 3); me.loops.foreach_set("vertex_index", f.astype(np.int32).ravel())
    me.polygons.add(len(f)); me.polygons.foreach_set("loop_start", np.arange(0, len(f) * 3, 3, dtype=np.int32)); me.polygons.foreach_set("use_smooth", smo.astype(bool)); me.update(calc_edges=True)
    a = me.attributes.new("rule", "FLOAT_VECTOR", "CORNER"); a.data.foreach_set("vector", np.c_[uv, np.zeros(len(uv))].astype(np.float32).ravel())
    a = me.attributes.new("ids", "FLOAT_VECTOR", "FACE"); a.data.foreach_set("vector", np.c_[mat, prt, np.zeros(len(f))].astype(np.float32).ravel())
    me.set_sharp_from_angle(angle=math.radians(38)); ob = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(ob); return ob

def material():
    m = bpy.data.materials.new("data"); m.use_nodes = True; t = m.node_tree; t.nodes.clear(); out = t.nodes.new("ShaderNodeOutputMaterial"); d = t.nodes.new("ShaderNodeBsdfDiffuse"); d.inputs[0].default_value = (1, 1, 1, 1); t.links.new(d.outputs[0], out.inputs[0])
    for name in ("rule", "ids"):
        a = t.nodes.new("ShaderNodeAttribute"); a.attribute_name = name; o = t.nodes.new("ShaderNodeOutputAOV"); o.aov_name = name; t.links.new(a.outputs["Vector"], o.inputs["Color"])
    g = t.nodes.new("ShaderNodeNewGeometry")
    for name, sock in (("place", "Position"), ("face", "Normal")):
        o = t.nodes.new("ShaderNodeOutputAOV"); o.aov_name = name; t.links.new(g.outputs[sock], o.inputs["Color"])
    return m

def render(meshes, cam, out, size, sun, light_samples=24, ao=12.0, casters=()):
    """cam: dict(eye, scale or lens, shift...). size: (w, h) in pixels of the data, already larger than the final picture. sun: direction light travels."""
    bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; sc.render.engine = "CYCLES"; m = material()
    for i, p in enumerate(meshes): ob = load(p, f"m{i}"); ob.data.materials.append(m)
    for i, p in enumerate(casters): ob = load(p, f"c{i}"); ob.data.materials.append(m); ob.visible_camera = False          # only their shadow is wanted
    c = bpy.data.cameras.new("c"); co = bpy.data.objects.new("c", c); sc.collection.objects.link(co); sc.camera = co; co.location = cam["eye"]; co.rotation_euler = (math.pi / 2, 0, cam.get("yaw", 0.0)); c.clip_end = 5000; c.clip_start = .05
    c.sensor_fit = "HORIZONTAL"; c.sensor_width = 36
    if "ortho" in cam: c.type = "ORTHO"; c.ortho_scale = cam["ortho"]
    else: c.lens = 36 * cam["far"] / cam["wide"]          # shows `wide` metres at a distance of `far`
    c.shift_x, c.shift_y = cam.get("shift", (0, 0))
    s = bpy.data.lights.new("s", "SUN"); s.energy = math.pi; s.angle = math.radians(cam.get("soft", .6)); so = bpy.data.objects.new("s", s); sc.collection.objects.link(so)
    from mathutils import Vector
    so.rotation_euler = Vector(sun).to_track_quat("-Z", "Y").to_euler()
    w = bpy.data.worlds.new("w"); sc.world = w; w.light_settings.distance = ao
    r = sc.render; r.resolution_x, r.resolution_y = size; r.resolution_percentage = 100; r.film_transparent = True; vl = sc.view_layers[0]
    cy = sc.cycles; cy.device = "CPU"; cy.use_denoising = False; cy.max_bounces = 0; cy.use_adaptive_sampling = False
    im = r.image_settings
    if hasattr(im, "media_type"): im.media_type = "MULTI_LAYER_IMAGE"
    im.file_format = "OPEN_EXR_MULTILAYER"; im.color_depth = "32"; im.exr_codec = "ZIP"
    for name in ("rule", "ids", "place", "face"): a = vl.aovs.add(); a.name = name; a.type = "COLOR"
    # once for the shapes: one ray through the middle of every pixel, nothing mixed
    cy.samples = 1; cy.pixel_filter_type = "BOX"; cy.filter_width = .01; s.energy = 0; r.filepath = out + "_shape.exr"; bpy.ops.render.render(write_still=True)
    # once for the light
    for a in list(vl.aovs): vl.aovs.remove(a)
    s.energy = math.pi; cy.samples = light_samples; cy.filter_width = 1.0; vl.use_pass_ambient_occlusion = True; vl.use_pass_diffuse_direct = True; r.filepath = out + "_light.exr"; bpy.ops.render.render(write_still=True)

def read(out):
    def grab(path):
        with OpenEXR.File(path, separate_channels=True) as f: return {k.split(".", 1)[-1]: v.pixels for part in f.parts for k, v in part.channels.items()}
    a = grab(out + "_shape.exr"); b = grab(out + "_light.exr"); pick = lambda d, *n: next(d[k] for k in n if k in d)
    three = lambda d, n: np.stack([pick(d, f"{n}.{x}", f"{n}.{y}") for x, y in zip("RGB", "XYZ")], -1)
    rule, ids, place, face = (three(a, n) for n in ("rule", "ids", "place", "face"))
    seen = [v for k, v in a.items() if k.endswith(".A") and "ombined" in k or k == "Alpha"][:1]
    sun = [v for k, v in b.items() if "iffDir" in k or "iffuse Direct" in k]; occ = [v for k, v in b.items() if k.startswith("AO") or "mbient" in k]
    return dict(rule=rule[..., :2], mat=np.round(ids[..., 0]).astype(np.int32), part=np.round(ids[..., 1]).astype(np.int32), place=place, face=face, solid=(np.abs(face).sum(-1) > .5), sun=sun[0], ao=occ[0], names=list(a) + list(b))
